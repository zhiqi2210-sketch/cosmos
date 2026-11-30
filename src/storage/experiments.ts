import { experimentDB } from './db'
import { useStore } from '../store/useStore'
import { controller, normalizeParams, DEFAULT_PARAMS } from '../store/controller'
import { cloneBodies, newId } from '../physics/body'
import { downloadJson } from '../utils/download'
import type { Body, BodyType, CollisionMode, ExperimentRecord, GravityModel, IntegratorType, Mode } from '../types'

export const SCHEMA_VERSION = 2

const BODY_TYPES: BodyType[] = ['star', 'planet', 'moon', 'asteroid', 'comet', 'blackhole']
const MODES: Mode[] = ['universe', 'twoBody', 'threeBody', 'collision', 'blackhole']
const INTEGRATORS: IntegratorType[] = ['verlet', 'leapfrog', 'semiImplicit', 'rk4']
const COLLISIONS: CollisionMode[] = ['none', 'merge', 'inelastic', 'elastic']
const GRAVITY: GravityModel[] = ['direct', 'barnesHut']

export function buildRecord(): ExperimentRecord {
  const s = useStore.getState()
  const now = Date.now()
  return {
    id: s.currentExperimentId ?? newId(),
    name: s.experimentName.trim() || '未命名实验',
    createdAt: s.currentCreatedAt ?? now,
    updatedAt: now,
    schemaVersion: SCHEMA_VERSION,
    mode: s.mode,
    params: { ...s.params },
    speed: s.speed,
    bodies: cloneBodies(s.bodies),
    initialBodies: cloneBodies(controller.initialBodies.length ? controller.initialBodies : s.bodies),
    simTime: controller.time,
    metrics: controller.metrics.slice(-2000).map((m) => ({ ...m })),
    baselineEnergy: controller.E0,
  }
}

function isVec(v: unknown): v is { x: number; y: number; z: number } {
  if (!v || typeof v !== 'object') return false
  const p = v as Record<string, unknown>
  return Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)
}

/** 校验并补全单个天体；不合法时抛错（中文提示） */
function normalizeBody(raw: unknown, index: number): Body {
  if (!raw || typeof raw !== 'object') throw new Error(`第 ${index + 1} 个天体不是对象`)
  const b = raw as Partial<Body>
  if (typeof b.name !== 'string' || !b.name.trim()) throw new Error(`第 ${index + 1} 个天体缺少名称`)
  if (!b.type || !BODY_TYPES.includes(b.type)) throw new Error(`天体「${b.name}」类型非法`)
  if (!Number.isFinite(b.mass) || (b.mass as number) <= 0) throw new Error(`天体「${b.name}」质量必须为正数`)
  if (!Number.isFinite(b.radius) || (b.radius as number) <= 0) throw new Error(`天体「${b.name}」半径必须为正数`)
  if (!isVec(b.position)) throw new Error(`天体「${b.name}」位置不是三个有限数`)
  if (!isVec(b.velocity)) throw new Error(`天体「${b.name}」速度不是三个有限数`)
  const mass = b.mass as number
  const radius = b.radius as number
  const type = b.type as BodyType
  return {
    id: typeof b.id === 'string' && b.id ? b.id : newId(),
    name: b.name,
    type,
    mass,
    radius,
    position: { ...b.position },
    velocity: { ...b.velocity },
    acceleration: isVec(b.acceleration) ? { ...b.acceleration } : { x: 0, y: 0, z: 0 },
    color: typeof b.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color : '#8fa8ff',
    density: Number.isFinite(b.density) ? (b.density as number) : mass / ((4 / 3) * Math.PI * radius ** 3),
    isStatic: typeof b.isStatic === 'boolean' ? b.isStatic : false,
    collisionEnabled: typeof b.collisionEnabled === 'boolean' ? b.collisionEnabled : true,
    luminosity: Number.isFinite(b.luminosity) ? (b.luminosity as number) : b.type === 'star' ? 1 : 0,
    seed: Number.isFinite(b.seed) ? (b.seed as number) : Math.floor(Math.random() * 1e6),
  }
}

function normalizeBodies(raw: unknown): Body[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('实验至少需要一个天体')
  if (raw.length > 5000) throw new Error('天体数量超过 5000，无法导入')
  return raw.map(normalizeBody)
}

/** 把任意来源的 JSON 规范化为可保存的实验记录，失败时抛错 */
export function normalizeRecord(raw: unknown): ExperimentRecord {
  if (!raw || typeof raw !== 'object') throw new Error('文件内容不是 JSON 对象')
  const data = raw as Partial<ExperimentRecord>
  if (typeof data.name !== 'string' || !data.name.trim()) throw new Error('缺少实验名称（name）')
  if (!data.mode || !MODES.includes(data.mode)) throw new Error('实验模式（mode）非法')

  const params = normalizeParams(data.params)
  if (!INTEGRATORS.includes(params.integrator)) throw new Error('积分器（integrator）非法')
  if (!COLLISIONS.includes(params.collisionMode)) throw new Error('碰撞模型（collisionMode）非法')
  if (params.gravityModel && !GRAVITY.includes(params.gravityModel)) throw new Error('引力求解器（gravityModel）非法')
  if (!Number.isFinite(params.dt) || params.dt <= 0) throw new Error('时间步长（dt）必须为正数')
  if (!Number.isFinite(params.softening) || params.softening < 0) throw new Error('软化长度（softening）不能为负')

  const bodies = normalizeBodies(data.bodies)
  const initialBodies = Array.isArray(data.initialBodies) && data.initialBodies.length ? normalizeBodies(data.initialBodies) : bodies.map((b) => ({ ...b }))

  const metrics = Array.isArray(data.metrics)
    ? data.metrics
        .filter((m) => m && Number.isFinite(m.t) && Number.isFinite(m.E))
        .slice(-2400)
        .map((m) => ({ t: m.t, K: m.K ?? 0, U: m.U ?? 0, E: m.E, Px: m.Px ?? 0, Py: m.Py ?? 0, Pz: m.Pz ?? 0, Lx: m.Lx ?? 0, Ly: m.Ly ?? 0, Lz: m.Lz ?? 0 }))
    : []

  return {
    id: newId(),
    name: data.name.trim().slice(0, 80),
    createdAt: Number.isFinite(data.createdAt) ? (data.createdAt as number) : Date.now(),
    updatedAt: Date.now(),
    schemaVersion: SCHEMA_VERSION,
    mode: data.mode,
    params,
    speed: Number.isFinite(data.speed) && (data.speed as number) > 0 ? (data.speed as number) : 1,
    bodies,
    initialBodies,
    simTime: Number.isFinite(data.simTime) ? (data.simTime as number) : 0,
    metrics,
    baselineEnergy: Number.isFinite(data.baselineEnergy) ? (data.baselineEnergy as number) : undefined,
  }
}

export async function saveCurrentExperiment(silent = false): Promise<ExperimentRecord | null> {
  const store = useStore.getState()
  if (!store.bodies.length) {
    store.pushToast('没有可保存的天体', '请先创建或载入一个实验', 'warning')
    return null
  }
  const record = buildRecord()
  try {
    await experimentDB.put(record)
    store.setCurrentExperiment(record.id, record.createdAt)
    store.markDirty(false)
    const list = await experimentDB.list()
    store.setExperiments(list)
    if (!silent) store.pushToast('实验已保存', `${record.name} · ${record.bodies.length} 个天体`, 'success')
    return record
  } catch (e) {
    store.pushToast('保存失败', e instanceof Error ? e.message : '未知错误', 'danger')
    return null
  }
}

/** 另存为副本（新 id + 名称后缀） */
export async function saveAsNewExperiment(name?: string): Promise<ExperimentRecord | null> {
  const s = useStore.getState()
  const record = { ...buildRecord(), id: newId(), createdAt: Date.now(), name: name ?? `${s.experimentName} 副本` }
  try {
    await experimentDB.put(record)
    s.setCurrentExperiment(record.id, record.createdAt)
    s.setExperimentName(record.name)
    s.markDirty(false)
    s.setExperiments(await experimentDB.list())
    s.pushToast('已另存为新实验', record.name, 'success')
    return record
  } catch (e) {
    s.pushToast('另存失败', e instanceof Error ? e.message : '未知错误', 'danger')
    return null
  }
}

export async function refreshExperimentList() {
  const list = await experimentDB.list()
  useStore.getState().setExperiments(list)
  return list
}

export async function deleteExperiment(id: string) {
  await experimentDB.remove(id)
  await refreshExperimentList()
  const s = useStore.getState()
  if (s.currentExperimentId === id) s.setCurrentExperiment(null, null)
  s.pushToast('实验已删除', '', 'info')
}

export async function duplicateExperiment(record: ExperimentRecord) {
  const copy: ExperimentRecord = {
    ...record,
    id: newId(),
    name: `${record.name} 副本`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    bodies: cloneBodies(record.bodies),
    initialBodies: cloneBodies(record.initialBodies),
  }
  await experimentDB.put(copy)
  await refreshExperimentList()
  useStore.getState().pushToast('实验已复制', copy.name, 'success')
  return copy
}

export function exportExperiment(record: ExperimentRecord) {
  downloadJson(`${record.name.replace(/[\\/:*?"<>|]/g, '_')}.cosmos.json`, {
    ...record,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
  })
}

export async function importExperimentFile(file: File): Promise<ExperimentRecord | null> {
  try {
    const text = await file.text()
    if (text.length > 40 * 1024 * 1024) throw new Error('文件过大（> 40 MB）')
    const data = JSON.parse(text) as unknown
    const record = normalizeRecord(data)
    await experimentDB.put(record)
    await refreshExperimentList()
    useStore.getState().pushToast('实验已导入', `${record.name} · ${record.bodies.length} 个天体`, 'success')
    return record
  } catch (e) {
    useStore.getState().pushToast('导入失败', e instanceof Error ? e.message : '未知错误', 'danger')
    return null
  }
}

/* 保留 DEFAULT_PARAMS 的引用以便旧版导入代码搜索到参数位置 */
