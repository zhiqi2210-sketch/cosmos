import type {
  Body,
  BodySeries,
  CollisionEvent,
  EngineParams,
  MetricSample,
  SystemSnapshot,
} from '../types'
import { AU_TO_SCENE, G } from './constants'
import { INTEGRATORS } from './integrators'
import { resolveCollisions } from './collisions'
import { computeConservation, makeSnapshot } from './conservation'
import { cloneBodies } from './body'

const MAX_METRICS = 1500
const MAX_SERIES = 900

export interface ControllerEvent {
  type: 'collision'
  event: CollisionEvent
}

/**
 * 模拟控制器：负责积分推进、轨迹缓存、时间序列采样与守恒量统计。
 * 它不持有 Body 数组，而是直接操作 store 中的同一批对象引用 ——
 * 因此物理状态变化不会触发 React 重渲染，渲染层通过 useFrame 直接读取。
 */
export class SimulationController {
  time = 0
  steps = 0
  E0 = 0
  metrics: MetricSample[] = []
  bodySeries = new Map<string, BodySeries>()
  trails = new Map<string, number[]>()
  initialBodies: Body[] = []
  events: ControllerEvent[] = []
  private accumulator = 0
  private params: EngineParams
  private lastEnergy: SystemSnapshot | null = null
  /** 供 UI 读取的实时系统状态 */
  snapshot: SystemSnapshot = {
    K: 0,
    U: 0,
    E: 0,
    Px: 0,
    Py: 0,
    Pz: 0,
    Lx: 0,
    Ly: 0,
    Lz: 0,
    energyError: 0,
    E0: 0,
    bodyCount: 0,
  }

  constructor(params: EngineParams) {
    this.params = params
  }

  setParams(p: EngineParams) {
    this.params = p
  }

  getParams() {
    return this.params
  }

  /** 重置到初始条件 */
  reset(bodies: Body[]) {
    this.time = 0
    this.steps = 0
    this.accumulator = 0
    this.metrics = []
    this.bodySeries.clear()
    this.trails.clear()
    this.events = []
    this.initialBodies = cloneBodies(bodies)
    const c = computeConservation(bodies, G, this.params.softening)
    this.E0 = c.E
    this.snapshot = makeSnapshot(c, this.E0, bodies.length)
    this.sample(bodies, true)
  }

  /** 结构变化（新增/删除/合并天体）后重新基线化能量误差 */
  rebaseline(bodies: Body[]) {
    const c = computeConservation(bodies, G, this.params.softening)
    this.E0 = c.E
    this.snapshot = makeSnapshot(c, this.E0, bodies.length)
  }

  captureInitial(bodies: Body[]) {
    this.initialBodies = cloneBodies(bodies)
  }

  /** 清空轨迹与统计，但保留初始条件 */
  clearHistory(bodies: Body[]) {
    this.metrics = []
    this.bodySeries.clear()
    this.trails.clear()
    this.steps = 0
    this.time = 0
    this.accumulator = 0
    this.rebaseline(bodies)
    this.sample(bodies, true)
  }

  /**
   * 按真实帧时间推进模拟。
   * speedDaysPerSec：每秒模拟多少天（界面上的"模拟速度"）
   */
  advance(bodies: Body[], dtReal: number, speedDaysPerSec: number): number {
    if (dtReal <= 0) return 0
    const params = this.params
    const simSeconds = speedDaysPerSec * 86400 * dtReal
    this.accumulator += simSeconds
    let steps = 0
    const maxSteps = Math.max(1, params.maxStepsPerFrame)
    while (this.accumulator >= params.dt && steps < maxSteps) {
      this.stepOnce(bodies, params)
      this.accumulator -= params.dt
      steps++
    }
    if (steps >= maxSteps) this.accumulator = 0
    return steps
  }

  /** 单步推进（供"单步"按钮使用） */
  stepManual(bodies: Body[]) {
    this.stepOnce(bodies, this.params)
    this.accumulator = 0
  }

  private stepOnce(bodies: Body[], params: EngineParams) {
    INTEGRATORS[params.integrator](bodies, params.dt, G, params.softening)
    const events = resolveCollisions(bodies, { mode: params.collisionMode }, this.time)
    this.time += params.dt
    this.steps++

    if (events.length) {
      for (const e of events) {
        this.events.push({ type: 'collision', event: e })
        this.trails.delete(e.aId === e.mergedInto ? e.bId : e.aId)
        this.bodySeries.delete(e.aId === e.mergedInto ? e.bId : e.aId)
      }
    }

    if (this.steps % Math.max(1, params.trailEvery) === 0) this.pushTrails(bodies)
    if (this.steps % Math.max(1, params.sampleEvery) === 0) this.sample(bodies)
  }

  private pushTrails(bodies: Body[]) {
    const max = Math.max(12, this.params.trailLength) * 3
    for (const b of bodies) {
      let arr = this.trails.get(b.id)
      if (!arr) {
        arr = []
        this.trails.set(b.id, arr)
      }
      arr.push(
        b.position.x / 1.495978707e11 * AU_TO_SCENE,
        b.position.y / 1.495978707e11 * AU_TO_SCENE,
        b.position.z / 1.495978707e11 * AU_TO_SCENE,
      )
      if (arr.length > max) arr.splice(0, arr.length - max)
    }
  }

  private sample(bodies: Body[], force = false) {
    const c = computeConservation(bodies, G, this.params.softening)
    this.snapshot = makeSnapshot(c, this.E0, bodies.length)
    this.lastEnergy = this.snapshot

    this.metrics.push({
      t: this.time,
      K: c.K,
      U: c.U,
      E: c.E,
      Px: c.P.x,
      Py: c.P.y,
      Pz: c.P.z,
      Lx: c.L.x,
      Ly: c.L.y,
      Lz: c.L.z,
    })

    for (const b of bodies) {
      let s = this.bodySeries.get(b.id)
      if (!s) {
        s = {
          id: b.id,
          name: b.name,
          color: b.color,
          t: [],
          speed: [],
          dist: [],
          px: [],
          py: [],
          pz: [],
        }
        this.bodySeries.set(b.id, s)
      }
      s.name = b.name
      s.t.push(this.time)
      s.speed.push(Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z))
      s.dist.push(Math.hypot(b.position.x, b.position.y, b.position.z))
      s.px.push(b.position.x)
      s.py.push(b.position.y)
      s.pz.push(b.position.z)
    }

    if (!force && this.metrics.length > MAX_METRICS) this.decimate()
  }

  /** 采样点过多时抽稀，保留完整时间跨度 */
  private decimate() {
    this.metrics = this.metrics.filter((_, i) => i % 2 === 0)
    for (const s of this.bodySeries.values()) {
      if (s.t.length > MAX_SERIES) {
        s.t = s.t.filter((_, i) => i % 2 === 0)
        s.speed = s.speed.filter((_, i) => i % 2 === 0)
        s.dist = s.dist.filter((_, i) => i % 2 === 0)
        s.px = s.px.filter((_, i) => i % 2 === 0)
        s.py = s.py.filter((_, i) => i % 2 === 0)
        s.pz = s.pz.filter((_, i) => i % 2 === 0)
      }
    }
  }

  /** 清理已不存在天体的轨迹与序列 */
  sync(bodies: Body[]) {
    const ids = new Set(bodies.map((b) => b.id))
    for (const k of Array.from(this.trails.keys())) if (!ids.has(k)) this.trails.delete(k)
    for (const k of Array.from(this.bodySeries.keys())) if (!ids.has(k)) this.bodySeries.delete(k)
  }

  drainEvents(): ControllerEvent[] {
    if (!this.events.length) return []
    const out = this.events
    this.events = []
    return out
  }

  getBodySeries(id: string) {
    return this.bodySeries.get(id)
  }
}
