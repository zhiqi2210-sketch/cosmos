import { create } from 'zustand'
import type {
  Body,
  CollisionMode,
  EngineParams,
  ExperimentRecord,
  IntegratorType,
  MetricSample,
  Mode,
  SystemSnapshot,
  Toast,
} from '../types'
import { controller } from './controller'
import { cloneBodies, createBody } from '../physics/body'
import { findPreset } from '../physics/presets'
import { DEFAULT_PARAMS } from './controller'

export type LeftTab = 'bodies' | 'create' | 'presets'
export type RightTab = 'inspector' | 'system'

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
  testsOpen: boolean
  mobilePanel: 'none' | 'left' | 'right'
  fitRequest: { token: number; distance?: number } | null

  // actions
  setMode: (mode: Mode) => void
  loadPreset: (key: string) => void
  addBody: (body: Body) => void
  removeBody: (id: string) => void
  duplicateBody: (id: string) => void
  updateBody: (id: string, patch: Partial<Body>) => void
  selectBody: (id: string | null) => void
  focusBody: (id: string | null) => void
  setPaused: (paused: boolean) => void
  togglePaused: () => void
  setSpeed: (speed: number) => void
  setParam: <K extends keyof EngineParams>(key: K, value: EngineParams[K]) => void
  resetSimulation: () => void
  clearTrails: () => void
  stepOnce: () => void
  setShow: (key: 'showTrails' | 'showOrbits' | 'showLabels' | 'showVectors' | 'showGrid', value: boolean) => void
  setLeftTab: (tab: LeftTab) => void
  setRightTab: (tab: RightTab) => void
  togglePanel: (key: 'analysisOpen' | 'managerOpen' | 'settingsOpen' | 'helpOpen' | 'testsOpen') => void
  setMobilePanel: (mobilePanel: 'none' | 'left' | 'right') => void
  requestFit: (distance?: number) => void
  pushToast: (title: string, detail?: string, tone?: Toast['tone']) => void
  dismissToast: (id: number) => void
  setExperimentName: (name: string) => void
  setCurrentExperiment: (id: string | null, createdAt: number | null) => void
  setExperiments: (list: ExperimentRecord[]) => void
  applyExperiment: (record: ExperimentRecord) => void
  setSnapshot: (snapshot: SystemSnapshot, simTime: number, metrics?: MetricSample[]) => void
  bumpUi: () => void
  markDirty: (dirty: boolean) => void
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
  simTime: 0,
  snapshot: {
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
  },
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
  testsOpen: false,
  mobilePanel: 'none',
  fitRequest: null,

  setMode: (mode) => set({ mode }),

  loadPreset: (key) => {
    const preset = findPreset(key)
    if (!preset) return
    const bodies = cloneBodies(preset.bodies)
    controller.reset(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      mode: preset.mode,
      speed: preset.speed,
      params: { ...get().params, dt: preset.dt },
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
      fitRequest: {
        token: (get().fitRequest?.token ?? 0) + 1,
        distance: preset.viewDistance,
      },
    })
    controller.setParams({ ...get().params, dt: preset.dt })
    get().pushToast('已载入实验预设', preset.name, 'success')
  },

  addBody: (body) => {
    const bodies = [...get().bodies, body]
    set({ bodies, bodiesVersion: get().bodiesVersion + 1, selectedId: body.id, dirty: true })
    controller.captureInitial(bodies)
    controller.rebaseline(bodies)
    controller.sync(bodies)
    get().pushToast('已创建天体', body.name, 'success')
  },

  removeBody: (id) => {
    const bodies = get().bodies.filter((b) => b.id !== id)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      selectedId: get().selectedId === id ? null : get().selectedId,
      focusedId: get().focusedId === id ? null : get().focusedId,
      dirty: true,
    })
    controller.captureInitial(bodies)
    controller.rebaseline(bodies)
    controller.sync(bodies)
  },

  duplicateBody: (id) => {
    const src = get().bodies.find((b) => b.id === id)
    if (!src) return
    const copy = createBody({
      ...src,
      id: undefined,
      name: `${src.name} 副本`,
      position: { x: src.position.x + src.radius * 3, y: src.position.y, z: src.position.z },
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
    controller.captureInitial(bodies)
    controller.rebaseline(bodies)
  },

  selectBody: (id) => set({ selectedId: id, rightTab: 'inspector' }),
  focusBody: (id) => set({ focusedId: id, selectedId: id }),

  setPaused: (paused) => set({ paused }),
  togglePaused: () => set({ paused: !get().paused }),
  setSpeed: (speed) => set({ speed }),
  setParam: (key, value) => {
    const params = { ...get().params, [key]: value }
    controller.setParams(params)
    set({ params, dirty: true })
  },

  resetSimulation: () => {
    const bodies = cloneBodies(controller.initialBodies.length ? controller.initialBodies : get().bodies)
    controller.reset(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      simTime: 0,
      snapshot: controller.snapshot,
      metrics: [],
      selectedId: bodies[0]?.id ?? null,
    })
    get().pushToast('已恢复初始状态', '轨迹与统计数据已清空', 'info')
  },

  clearTrails: () => {
    controller.clearHistory(get().bodies)
    set({ metrics: [], snapshot: controller.snapshot, simTime: controller.time })
  },

  stepOnce: () => {
    controller.stepManual(get().bodies)
    set({
      simTime: controller.time,
      snapshot: controller.snapshot,
      metrics: [...controller.metrics],
      metricsTick: get().metricsTick + 1,
    })
  },

  setShow: (key, value) => set({ [key]: value } as Partial<CosmosState>),
  setLeftTab: (leftTab) => set({ leftTab }),
  setRightTab: (rightTab) => set({ rightTab }),
  togglePanel: (key) => set({ [key]: !get()[key] } as Partial<CosmosState>),
  setMobilePanel: (mobilePanel) => set({ mobilePanel }),
  requestFit: (distance) =>
    set({
      fitRequest: { token: (get().fitRequest?.token ?? 0) + 1, distance },
      focusedId: null,
    }),

  pushToast: (title, detail, tone = 'info') => {
    const id = toastSeq++
    set({ toasts: [...get().toasts, { id, title, detail, tone }] })
    window.setTimeout(() => {
      set({ toasts: get().toasts.filter((t) => t.id !== id) })
    }, 4200)
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),

  setExperimentName: (name) => set({ experimentName: name, dirty: true }),
  setCurrentExperiment: (id, createdAt) =>
    set({ currentExperimentId: id, currentCreatedAt: createdAt }),
  setExperiments: (list) => set({ experiments: list }),

  applyExperiment: (record) => {
    const bodies = cloneBodies(record.bodies)
    controller.setParams(record.params)
    controller.reset(bodies)
    set({
      bodies,
      bodiesVersion: get().bodiesVersion + 1,
      mode: record.mode,
      params: { ...record.params },
      speed: record.speed,
      experimentName: record.name,
      currentExperimentId: record.id,
      currentCreatedAt: record.createdAt,
      selectedId: bodies[0]?.id ?? null,
      paused: false,
      metrics: record.metrics ?? [],
      simTime: record.simTime,
      snapshot: controller.snapshot,
      dirty: false,
    })
    get().pushToast('已载入实验', record.name, 'success')
  },

  setSnapshot: (snapshot, simTime, metrics) =>
    set({
      snapshot,
      simTime,
      uiTick: get().uiTick + 1,
      ...(metrics ? { metrics, metricsTick: get().metricsTick + 1 } : null),
    }),
  bumpUi: () => set({ uiTick: get().uiTick + 1 }),
  markDirty: (dirty) => set({ dirty }),
}))

export const selectBodies = (s: CosmosState) => s.bodies
export const selectSelectedBody = (s: CosmosState) =>
  s.bodies.find((b) => b.id === s.selectedId) ?? null
