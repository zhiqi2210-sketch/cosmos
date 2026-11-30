import { create } from 'zustand'
import type {
  Body,
  CollisionMode,
  EngineParams,
  ExperimentRecord,
  IntegratorType,
  MetricSample,
  Mode,
  SimError,
  SystemSnapshot,
  Toast,
  ViewMode,
} from '../types'
import { controller, DEFAULT_PARAMS, normalizeParams } from './controller'
import { cloneBodies, createBody } from '../physics/body'
import { findPreset } from '../physics/presets'

export type LeftTab = 'bodies' | 'create' | 'presets'
export type RightTab = 'inspector' | 'system'

const EMPTY_SNAPSHOT: SystemSnapshot = {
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
  energyDrift: 0,
  E0: 0,
  bodyCount: 0,
  effectiveDt: 0,
  stepsLastFrame: 0,
  stepsPerSecond: 0,
  throttled: false,
}

interface CosmosState {
  mode: Mode
  bodies: Body[]
  bodiesVersion: number
  selectedId: string | null
  focusedId: string | null
  paused: boolean
  speed: number
  params: EngineParams
  showTrails: boolean
  showOrbits: boolean
  showLabels: boolean
  showVectors: boolean
  showGrid: boolean
  showBarycenter: boolean
  viewMode: ViewMode
  simTime: number
  snapshot: SystemSnapshot
  metrics: MetricSample[]
  metricsTick: number
  uiTick: number
  experimentName: string
  dirty: boolean
  currentExperimentId: string | null
  currentCreatedAt: number | null
  experiments: ExperimentRecord[]
  toasts: Toast[]
  leftTab: LeftTab
  rightTab: RightTab
  analysisOpen: boolean
  managerOpen: boolean
  settingsOpen: boolean
  helpOpen: boolean
  aboutOpen: boolean
  testsOpen: boolean
  captureOpen: boolean
  mobilePanel: 'none' | 'left' | 'right'
  fitRequest: { token: number; distance?: number } | null
  captureRequest: number
  simError: SimError | null
  simWarning: string | null
  baselineAt: number
  baselineReason: string

  // actions
  setMode: (mode: Mode) => void
  loadPreset: (key: string) => void
  loadScene: (bodies: Body[], name: string, opts?: { params?: Partial<EngineParams>; mode?: Mode; speed?: number; viewDistance?: number }) => void
  addBody: (body: Body) => void
  removeBody: (id: string) => void
  duplicateBody: (id: string) => void
  updateBody: (id: string, patch: Partial<Body>) => void
  updateBodyPhysics: (id: string, patch: Partial<Body>) => void
  resetBodyToInitial: (id: string) => void
  selectBody: (id: string | null) => void
  focusBody: (id: string | null) => void
  setPaused: (paused: boolean) => void
  togglePaused: () => void
  setSpeed: (speed: number) => void
  setParam: <K extends keyof EngineParams>(key: K, value: EngineParams[K]) => void
  setParamsBulk: (patch: Partial<EngineParams>, reason?: string) => void
  rebaselineEnergy: (reason?: string) => void
  resetSimulation: () => void
  clearTrails: () => void
  stepOnce: () => void
  setShow: (
    key: 'showTrails' | 'showOrbits' | 'showLabels' | 'showVectors' | 'showGrid' | 'showBarycenter',
    value: boolean,
  ) => void
  setViewMode: (mode: ViewMode) => void
  setLeftTab: (tab: LeftTab) => void
  setRightTab: (tab: RightTab) => void
  togglePanel: (
    key: 'analysisOpen' | 'managerOpen' | 'settingsOpen' | 'helpOpen' | 'aboutOpen' | 'testsOpen' | 'captureOpen',
  ) => void
  closePanels: () => void
  setMobilePanel: (mobilePanel: 'none' | 'left' | 'right') => void
  requestFit: (distance?: number) => void
  requestCapture: () => void
  pushToast: (title: string, detail?: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
  setExperimentName: (name: string) => void
  setCurrentExperiment: (id: string | null, createdAt: number | null) => void
  setExperiments: (list: ExperimentRecord[]) => void
  applyExperiment: (record: ExperimentRecord) => void
  setSnapshot: (snapshot: SystemSnapshot, simTime: number, metrics?: MetricSample[]) => void
  bumpUi: () => void
  markDirty: (dirty: boolean) => void
  setSimError: (error: SimError | null) => void
  syncStructures: () => void
  dismissSimError: () => void
}

let toastSeq = 1

export const useStore = create<CosmosState>()((set, get) => ({
  mode: 'universe',
  bodies: [],
  bodiesVersion: 0,
  selectedId: null,
  focusedId: null,
  paused: false,
  speed: 20,
  params: { ...DEFAULT_PARAMS },
  showTrails: true,
  showOrbits: true,
  showLabels: true,
  showVectors: false,
  showGrid: false,
  showBarycenter: false,
  viewMode: 'perspective',
  simTime: 0,
  snapshot: { ...EMPTY_SNAPSHOT },
  metrics: [],
  metricsTick: 0,
  uiTick: 0,
  experimentName: '未命名实验',
  dirty: false,
  currentExperimentId: null,
  currentCreatedAt: null,
  experiments: [],
  toasts: [],
  leftTab: 'bodies',
  rightTab: 'inspector',
  analysisOpen: false,
  managerOpen: false,
  settingsOpen: false,
  helpOpen: false,
  aboutOpen: false,
  testsOpen: false,
  captureOpen: false,
  mobilePanel: 'none',
  fitRequest: null,
  captureRequest: 0,
  simError: null,
  simWarning: null,
  baselineAt: 0,
  baselineReason: '初始条件',

  setMode: (mode) => set({ mode }),

  loadPreset: (key) => {
    const preset = findPreset(key)
    if (!preset) return
    const bodies = cloneBodies(preset.bodies)
    // 以默认参数为基准，避免上一个实验的软化/碰撞/求解器设置「串味」到新预设
    const params: EngineParams = {
      ...normalizeParams({ ...DEFAULT_PARAMS, ...(preset.params ?? {}) }),
      dt: preset.dt,
    }
    controller.setParams(params)
    controller.reset(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      mode: preset.mode,
      speed: preset.speed,
      params,
      selectedId: bodies[0]?.id ?? null,
      focusedId: null,
      experimentName: preset.name,
      dirty: false,
      currentExperimentId: null,
      currentCreatedAt: null,
      paused: false,
      metrics: [],
      simTime: 0,
      snapshot: controller.snapshot,
      leftTab: 'bodies',
      simError: null,
      simWarning: null,
      baselineAt: 0,
      baselineReason: '实验载入',
      fitRequest: {
        token: (get().fitRequest?.token ?? 0) + 1,
        distance: preset.viewDistance,
      },
    })
    get().pushToast('已载入实验预设', preset.name, 'success')
  },

  loadScene: (bodies, name, opts = {}) => {
    const params: EngineParams = {
      ...normalizeParams({ ...DEFAULT_PARAMS, ...(opts.params ?? {}) }),
    }
    controller.setParams(params)
    controller.reset(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      mode: opts.mode ?? get().mode,
      speed: opts.speed ?? get().speed,
      params,
      selectedId: bodies[0]?.id ?? null,
      focusedId: null,
      experimentName: name,
      dirty: true,
      currentExperimentId: null,
      currentCreatedAt: null,
      paused: true,
      metrics: [],
      simTime: 0,
      snapshot: controller.snapshot,
      leftTab: 'bodies',
      simError: null,
      simWarning: null,
      baselineAt: 0,
      baselineReason: '自定义实验',
      fitRequest: {
        token: (get().fitRequest?.token ?? 0) + 1,
        distance: opts.viewDistance,
      },
    })
    get().pushToast('已生成实验', name, 'success')
  },

  addBody: (body) => {    const bodies = [...get().bodies, body]
    set({ bodies, bodiesVersion: get().bodiesVersion + 1, selectedId: body.id, dirty: true })
    controller.captureInitial(bodies)
    controller.rebaseline(bodies, '创建天体')
    controller.sync(bodies)
    get().pushToast('已创建天体', body.name, 'success')
  },

  removeBody: (id) => {
    const target = get().bodies.find((b) => b.id === id)
    const bodies = get().bodies.filter((b) => b.id !== id)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      selectedId: get().selectedId === id ? null : get().selectedId,
      focusedId: get().focusedId === id ? null : get().focusedId,
      dirty: true,
    })
    controller.clearBodyTrail(id)
    controller.captureInitial(bodies)
    controller.rebaseline(bodies, '删除天体')
    controller.sync(bodies)
    if (target) get().pushToast('已删除天体', target.name, 'info')
  },

  duplicateBody: (id) => {
    const src = get().bodies.find((b) => b.id === id)
    if (!src) return
    const copy = createBody({
      ...src,
      id: undefined,
      name: `${src.name} 副本`,
      position: { x: src.position.x + src.radius * 3, y: src.position.y, z: src.position.z },
      seed: Math.floor(Math.random() * 1e6),
    })
    get().addBody(copy)
  },

  updateBody: (id, patch) => {
    const bodies = get().bodies.map((b) => {
      if (b.id !== id) return b
      const next = { ...b, ...patch }
      if (patch.mass !== undefined || patch.radius !== undefined) {
        next.density = next.mass / ((4 / 3) * Math.PI * next.radius ** 3)
      }
      return next
    })
    set({ bodies, dirty: true })
  },

  updateBodyPhysics: (id, patch) => {
    const target = get().bodies.find((b) => b.id === id)
    if (!target) return
    const next = { ...target, ...patch }
    if (patch.isStatic) {
      next.velocity = { x: 0, y: 0, z: 0 }
    }
    if (patch.mass !== undefined || patch.radius !== undefined) {
      next.density = next.mass / ((4 / 3) * Math.PI * next.radius ** 3)
    }
    const bodies = get().bodies.map((b) => (b.id === id ? next : b))
    controller.clearBodyTrail(id)
    controller.captureInitial(bodies)
    controller.rebaseline(bodies, '编辑天体初始状态')
    controller.sync(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      paused: true,
      dirty: true,
      snapshot: controller.snapshot,
      baselineAt: controller.baselineAt,
      baselineReason: controller.baselineReason,
    })
    get().pushToast('已更新初始状态', `${next.name}：模拟已暂停，轨迹与能量基线已重置`, 'info')
  },

  resetBodyToInitial: (id) => {
    const init = controller.initialBodies.find((b) => b.id === id)
    if (!init) {
      get().pushToast('无法恢复', '该天体不在初始条件中（可能是后来新建的）', 'warning')
      return
    }
    const bodies = get().bodies.map((b) => (b.id === id ? { ...b, ...cloneBodies([init])[0] } : b))
    controller.clearBodyTrail(id)
    controller.rebaseline(bodies, '恢复天体初始状态')
    set({ bodies, bodiesVersion: get().bodiesVersion + 1, paused: true, dirty: true, snapshot: controller.snapshot })
  },

  selectBody: (id) => set({ selectedId: id, rightTab: 'inspector' }),
  focusBody: (id) => set({ focusedId: id, selectedId: id }),

  setPaused: (paused) => set({ paused }),
  togglePaused: () => set({ paused: !get().paused }),
  setSpeed: (speed) => set({ speed, dirty: true }),
  setParam: (key, value) => {
    const params = { ...get().params, [key]: value }
    controller.setParams(params)
    const forceLawChanged = key === 'softening' || key === 'gravityModel' || key === 'theta'
    set({ params, dirty: true })
    if (forceLawChanged) {
      controller.rebaseline(get().bodies, `参数变更（${String(key)}）`)
      set({
        snapshot: controller.snapshot,
        baselineAt: controller.baselineAt,
        baselineReason: controller.baselineReason,
      })
    }
  },

  setParamsBulk: (patch, reason = '参数批量变更') => {
    const params: EngineParams = normalizeParams({ ...get().params, ...patch })
    controller.setParams(params)
    set({ params, dirty: true })
    const forceLawChanged =
      patch.softening !== undefined ||
      patch.gravityModel !== undefined ||
      patch.theta !== undefined
    if (forceLawChanged) {
      controller.rebaseline(get().bodies, reason)
      set({ snapshot: controller.snapshot, baselineAt: controller.baselineAt, baselineReason: controller.baselineReason })
    }
  },

  rebaselineEnergy: (reason = '手动重建基线') => {
    controller.rebaseline(get().bodies, reason)
    set({
      snapshot: controller.snapshot,
      baselineAt: controller.baselineAt,
      baselineReason: controller.baselineReason,
    })
    get().pushToast('能量基线已重建', `${reason}：此后 ΔE/E 从当前状态起算`, 'info')
  },

  resetSimulation: () => {
    const bodies = cloneBodies(controller.initialBodies.length ? controller.initialBodies : get().bodies)
    controller.reset(bodies)
    controller.sync(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      simTime: 0,
      snapshot: controller.snapshot,
      metrics: [],
      selectedId: bodies[0]?.id ?? null,
      paused: false,
      simError: null,
      simWarning: null,
      baselineAt: 0,
      baselineReason: '恢复初始状态',
      dirty: true,
    })
    get().pushToast('已恢复初始状态', '轨迹与统计数据已清空', 'info')
  },

  clearTrails: () => {
    controller.clearHistory(get().bodies)
    set({ metrics: [], snapshot: controller.snapshot, simTime: controller.time })
  },

  stepOnce: () => {
    const result = controller.stepManual(get().bodies)
    set({
      simTime: controller.time,
      snapshot: controller.snapshot,
      metrics: [...controller.metrics],
      metricsTick: get().metricsTick + 1,
      paused: result.steps === 0 ? get().paused : true,
      simError: controller.error,
      simWarning: controller.warning,
    })
  },

  setShow: (key, value) => set({ [key]: value } as Partial<CosmosState>),
  setViewMode: (viewMode) => set({ viewMode }),
  setLeftTab: (leftTab) => set({ leftTab }),
  setRightTab: (rightTab) => set({ rightTab }),
  togglePanel: (key) => {
    const next = !get()[key]
    // 同一时间只保留一个浮层，避免互相遮挡
    if (next && key !== 'captureOpen') {
      set({ analysisOpen: false, managerOpen: false, settingsOpen: false, helpOpen: false, aboutOpen: false, testsOpen: false })
    }
    set({ [key]: next } as Partial<CosmosState>)
  },
  closePanels: () =>
    set({
      analysisOpen: false,
      managerOpen: false,
      settingsOpen: false,
      helpOpen: false,
      aboutOpen: false,
      testsOpen: false,
      captureOpen: false,
      mobilePanel: 'none',
    }),
  setMobilePanel: (mobilePanel) => set({ mobilePanel }),
  requestFit: (distance) =>
    set({
      fitRequest: { token: (get().fitRequest?.token ?? 0) + 1, distance },
      focusedId: null,
    }),
  requestCapture: () => set({ captureRequest: get().captureRequest + 1 }),

  pushToast: (title, detail, tone = 'info') => {
    const id = toastSeq++
    set({ toasts: [...get().toasts, { id, title, detail, tone }] })
    window.setTimeout(() => {
      set({ toasts: get().toasts.filter((t) => t.id !== id) })
    }, 4200)
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),

  setExperimentName: (name) => set({ experimentName: name, dirty: true }),
  setCurrentExperiment: (id, createdAt) => set({ currentExperimentId: id, currentCreatedAt: createdAt }),
  setExperiments: (list) => set({ experiments: list }),

  applyExperiment: (record) => {
    const params = normalizeParams(record.params)
    const bodies = cloneBodies(record.bodies)
    const initial = record.initialBodies?.length ? cloneBodies(record.initialBodies) : cloneBodies(bodies)
    controller.setParams(params)
    controller.reset(bodies)
    controller.initialBodies = initial
    if (record.metrics?.length) {
      controller.restoreSeries(record.metrics, record.simTime)
      controller.E0 = record.baselineEnergy ?? controller.E0
      controller.baselineAt = 0
      controller.baselineReason = '载入已保存实验'
    }
    controller.refreshSnapshot(bodies)
    controller.sync(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      mode: record.mode,
      params,
      speed: record.speed,
      experimentName: record.name,
      currentExperimentId: record.id,
      currentCreatedAt: record.createdAt,
      selectedId: bodies[0]?.id ?? null,
      focusedId: null,
      paused: true,
      metrics: record.metrics ?? [],
      metricsTick: get().metricsTick + 1,
      simTime: controller.time,
      snapshot: controller.snapshot,
      dirty: false,
      simError: null,
      simWarning: null,
      baselineAt: controller.baselineAt,
      baselineReason: controller.baselineReason,
    })
    get().pushToast('已载入实验', record.name, 'success')
  },

  setSnapshot: (snapshot, simTime, metrics) =>
    set({
      snapshot,
      simTime,
      uiTick: get().uiTick + 1,
      simError: controller.error,
      simWarning: controller.warning,
      ...(metrics ? { metrics, metricsTick: get().metricsTick + 1 } : null),
    }),
  bumpUi: () => set({ uiTick: get().uiTick + 1 }),
  markDirty: (dirty) => set({ dirty }),
  setSimError: (simError) => set({ simError }),
  dismissSimError: () => {
    controller.clearError()
    set({ simError: null })
  },

  syncStructures: () => {
    const change = controller.consumeStructureChange()
    if (!change) return
    let selectedId = get().selectedId
    let focusedId = get().focusedId
    for (const m of change.merged) {
      if (selectedId === m.from) selectedId = m.to
      if (focusedId === m.from) focusedId = m.to
    }
    const bodies = [...get().bodies]
    controller.sync(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      selectedId,
      focusedId,
      simTime: controller.time,
      snapshot: controller.snapshot,
      baselineAt: controller.baselineAt,
      baselineReason: controller.baselineReason,
    })
  },
}))

export const selectBodies = (s: CosmosState) => s.bodies
export const selectSelectedBody = (s: CosmosState) =>
  s.bodies.find((b) => b.id === s.selectedId) ?? null

export const COLLISION_LABEL: Record<CollisionMode, string> = {
  none: '关闭',
  merge: '完全非弹性（合并）',
  inelastic: '完全非弹性（保留两体）',
  elastic: '弹性（恢复系数可调）',
}

export const INTEGRATOR_OPTIONS: { value: IntegratorType; label: string }[] = [
  { value: 'verlet', label: 'Velocity Verlet（默认）' },
  { value: 'leapfrog', label: 'Leapfrog (KDK)' },
  { value: 'rk4', label: 'Runge–Kutta 4' },
  { value: 'semiImplicit', label: 'Semi-implicit Euler' },
]
