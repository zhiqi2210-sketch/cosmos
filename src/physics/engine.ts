import type {
  Body,
  BodySeries,
  CollisionEvent,
  EngineParams,
  MetricSample,
  SimError,
  SystemSnapshot,
} from '../types'
import { AU, AU_TO_SCENE, G, M_TO_SCENE } from './constants'
import { INTEGRATORS } from './integrators'
import { resolveCollisions } from './collisions'
import { computeConservation, makeSnapshot } from './conservation'
import { cloneBodies } from './body'

const MAX_METRICS = 2400
const MAX_SERIES = 1600

export interface ControllerEvent {
  type: 'collision'
  event: CollisionEvent
}

export interface AdvanceResult {
  steps: number
  /** 本帧实际消耗的模拟时间（秒） */
  simSeconds: number
  /** 本帧使用的有效步长（自适应时小于设定 dt） */
  effectiveDt: number
  /** 因预算/步数上限而未能算完请求的时间 */
  throttled: boolean
  elapsedMs: number
}

/**
 * 模拟控制器：负责积分推进、自适应步长、轨迹缓存、时间序列采样与守恒量统计。
 * 它不持有 Body 数组，而是直接操作 store 中的同一批对象引用 ——
 * 因此物理状态变化不会触发 React 重渲染，渲染层通过 useFrame 直接读取。
 */
export class SimulationController {
  time = 0
  steps = 0
  E0 = 0
  /** 能量基线建立时刻 */
  baselineAt = 0
  /** 基线重置原因（用于 UI 说明） */
  baselineReason = ''
  metrics: MetricSample[] = []
  bodySeries = new Map<string, BodySeries>()
  trails = new Map<string, number[]>()
  initialBodies: Body[] = []
  events: ControllerEvent[] = []
  /** 最近一次推进的诊断 */
  effectiveDt = 0
  stepsPerSecond = 0
  lastStepMs = 0
  throttled = false
  error: SimError | null = null
  /** 数值监视：相对能量误差超过阈值时给出警告（不会中断） */
  warning: string | null = null
  /** 结构变化计数：合并碰撞删除天体后自增，供 UI 同步数组引用 */
  structureVersion = 0
  lastStructureChange: { merged: { from: string; to: string }[]; removed: string[] } | null = null

  private accumulator = 0
  private params: EngineParams
  private diag = { minPairTimescale: -1, maxAcceleration: 0 }
  private lastAdvanceWall = 0
  private stepsWindowStart = 0
  private stepsWindowCount = 0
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
    energyDrift: 0,
    E0: 0,
    bodyCount: 0,
    effectiveDt: 0,
    stepsLastFrame: 0,
    stepsPerSecond: 0,
    throttled: false,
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
    this.error = null
    this.warning = null
    this.throttled = false
    this.initialBodies = cloneBodies(bodies)
    this.stepsWindowStart = 0
    this.stepsWindowCount = 0
    this.stepsPerSecond = 0
    const c = computeConservation(bodies, G, this.params.softening)
    this.E0 = c.E
    this.baselineAt = 0
    this.baselineReason = '初始条件'
    this.snapshot = makeSnapshot(c, this.E0, bodies.length, this.diagnosticMeta())
    this.sample(bodies, true)
  }

  /** 结构变化（新增/删除/合并天体）或参数变化后重新建立能量基线 */
  rebaseline(bodies: Body[], reason = '结构变化') {
    const c = computeConservation(bodies, G, this.params.softening)
    this.E0 = c.E
    this.baselineAt = this.time
    this.baselineReason = reason
    this.snapshot = makeSnapshot(c, this.E0, bodies.length, this.diagnosticMeta())
  }

  captureInitial(bodies: Body[]) {
    this.initialBodies = cloneBodies(bodies)
  }

  /** 清空轨迹与统计，但保留初始条件与当前时刻 */
  clearHistory(bodies: Body[]) {
    this.metrics = []
    this.bodySeries.clear()
    this.trails.clear()
    this.accumulator = 0
    this.rebaseline(bodies, '清空历史')
    this.sample(bodies, true)
  }

  /** 从保存的实验恢复时间序列（用于加载历史实验） */
  restoreSeries(metrics: MetricSample[], time: number) {
    this.metrics = metrics.map((m) => ({ ...m }))
    this.time = Math.max(0, time)
    this.steps = 0
    this.accumulator = 0
  }

  private diagnosticMeta() {
    return {
      effectiveDt: this.effectiveDt,
      stepsLastFrame: 0,
      stepsPerSecond: this.stepsPerSecond,
      throttled: this.throttled,
    }
  }

  /**
   * 自适应步长：取「设定的 dt」与「安全系数 × 最短动力学时间」的较小者。
   * 最短动力学时间 τ = sqrt(d³ / (G(m₁+m₂)))，d 为最近两体间距。
   * 若当前使用 Barnes–Hut（无逐对距离），退化为 sqrt(ε / a_max)。
   */
  private computeEffectiveDt(): number {
    const p = this.params
    if (!p.adaptive) return p.dt
    const eta = Math.min(0.5, Math.max(0.001, p.adaptiveEta))
    let limit = Infinity
    if (this.diag.minPairTimescale > 0) {
      limit = eta * this.diag.minPairTimescale
    } else if (this.diag.maxAcceleration > 0) {
      const scale = p.softening > 0 ? p.softening : AU * 1e-3
      limit = eta * Math.sqrt(scale / this.diag.maxAcceleration)
    }
    if (!Number.isFinite(limit) || limit <= 0) return p.dt
    return Math.min(p.dt, Math.max(p.dt * 1e-4, limit))
  }

  /**
   * 按真实帧时间推进模拟。
   * speedDaysPerSec：每秒模拟多少天（界面上的「模拟速度」）
   */
  advance(bodies: Body[], dtReal: number, speedDaysPerSec: number): AdvanceResult {
    const started = performance.now()
    if (dtReal <= 0 || bodies.length === 0) {
      return { steps: 0, simSeconds: 0, effectiveDt: this.effectiveDt, throttled: false, elapsedMs: 0 }
    }
    if (this.error) {
      return { steps: 0, simSeconds: 0, effectiveDt: this.effectiveDt, throttled: false, elapsedMs: 0 }
    }
    const params = this.params
    const budgetMs = Math.max(2, params.stepBudgetMs || 12)
    const maxSteps = Math.max(1, params.maxStepsPerFrame || 4000)
    const simSeconds = speedDaysPerSec * 86400 * dtReal
    this.accumulator += simSeconds
    let steps = 0
    let simUsed = 0
    let dtEff = this.computeEffectiveDt()

    while (this.accumulator >= dtEff && steps < maxSteps) {
      if (!this.stepOnce(bodies, dtEff)) {
        this.accumulator = 0
        break
      }
      // 用「实际步长」扣减累加器：自适应时步长更小，需要更多步
      this.accumulator -= dtEff
      simUsed += dtEff
      steps++
      if (performance.now() - started > budgetMs) break
      dtEff = this.computeEffectiveDt()
    }
    const throttled = this.error ? false : this.accumulator >= dtEff
    if (!throttled) this.accumulator = Math.max(0, this.accumulator)
    // 严重积压时丢弃，避免「越算越落后」的死亡螺旋。
    // 注意阈值必须高于 dt：否则大步长永远攒不够一个步长（自适应/粗步长场景）。
    const backlogLimit = Math.max(86400, params.dt * 8)
    if (this.accumulator > backlogLimit) this.accumulator = 0

    const elapsed = performance.now() - started
    this.lastStepMs = elapsed
    this.throttled = throttled
    this.snapshot = { ...this.snapshot, effectiveDt: dtEff, stepsLastFrame: steps, throttled }
    this.updateStepsPerSecond(steps)
    this.lastAdvanceWall = started
    return { steps, simSeconds: simUsed, effectiveDt: dtEff, throttled, elapsedMs: elapsed }
  }

  private updateStepsPerSecond(steps: number) {
    const now = performance.now()
    if (this.stepsWindowStart === 0) this.stepsWindowStart = now
    this.stepsWindowCount += steps
    const span = now - this.stepsWindowStart
    if (span >= 800) {
      this.stepsPerSecond = (this.stepsWindowCount / span) * 1000
      this.stepsWindowStart = now
      this.stepsWindowCount = 0
    }
  }

  /** 单步推进（供「单步」按钮使用） */
  stepManual(bodies: Body[]): AdvanceResult {
    const started = performance.now()
    if (this.error) {
      return { steps: 0, simSeconds: 0, effectiveDt: this.effectiveDt, throttled: false, elapsedMs: 0 }
    }
    const dtEff = this.computeEffectiveDt()
    this.effectiveDt = dtEff
    const ok = this.stepOnce(bodies)
    this.accumulator = 0
    this.lastStepMs = performance.now() - started
    this.snapshot = { ...this.snapshot, effectiveDt: dtEff, stepsLastFrame: ok ? 1 : 0 }
    return {
      steps: ok ? 1 : 0,
      simSeconds: ok ? dtEff : 0,
      effectiveDt: dtEff,
      throttled: false,
      elapsedMs: this.lastStepMs,
    }
  }

  private stepOnce(bodies: Body[], dtOverride?: number): boolean {
    const params = this.params
    const dt = dtOverride ?? this.computeEffectiveDt()
    this.effectiveDt = dt
    const model = params.gravityModel
    const evalResult = INTEGRATORS[params.integrator](bodies, dt, G, params.softening, {
      model,
      theta: params.theta,
    })
    this.diag = {
      minPairTimescale: evalResult.minPairTimescale,
      maxAcceleration: evalResult.maxAcceleration,
    }
    this.time += dt
    this.steps++

    if (params.collisionMode !== 'none') {
      const collisions = resolveCollisions(bodies, {
        mode: params.collisionMode,
        threshold: params.collisionThreshold,
        restitution: params.restitution,
      }, this.time)
      if (collisions.length) this.applyCollisions(bodies, collisions)
    }

    const failure = this.detectInvalidState(bodies)
    if (failure) {
      this.error = failure
      this.snapshot = { ...this.snapshot, effectiveDt: this.effectiveDt }
      return false
    }

    if (this.steps % Math.max(1, params.trailEvery) === 0) this.pushTrails(bodies)
    if (this.steps % Math.max(1, params.sampleEvery) === 0) this.sample(bodies)
    return true
  }

  private applyCollisions(bodies: Body[], collisions: CollisionEvent[]) {
    const merged: { from: string; to: string }[] = []
    const removed: string[] = []
    let dissipative = false
    for (const e of collisions) {
      this.events.push({ type: 'collision', event: e })
      if (e.kind !== 'elastic' || this.params.restitution < 0.999) dissipative = true
      if (e.kind === 'merge' && e.mergedInto) {
        const loser = e.mergedInto === e.aId ? e.bId : e.aId
        merged.push({ from: loser, to: e.mergedInto })
        removed.push(loser)
        this.trails.delete(e.aId)
        this.trails.delete(e.bId)
        this.bodySeries.delete(e.aId)
        this.bodySeries.delete(e.bId)
      }
    }
    if (merged.length) {
      this.structureVersion++
      this.lastStructureChange = { merged, removed }
    }
    // 只有真正耗散机械能的碰撞才需要重建基线；完全弹性碰撞不应清掉误差曲线
    if (dissipative) this.rebaseline(bodies, '非弹性碰撞后重建基线')
  }

  private detectInvalidState(bodies: Body[]): SimError | null {
    for (const b of bodies) {
      if (!Number.isFinite(b.mass) || b.mass <= 0) {
        return { kind: 'invalid', time: this.time, message: `「${b.name}」质量非法（${b.mass}）` }
      }
      if (!Number.isFinite(b.radius) || b.radius <= 0) {
        return { kind: 'invalid', time: this.time, message: `「${b.name}」半径非法（${b.radius}）` }
      }
      if (
        !Number.isFinite(b.position.x) ||
        !Number.isFinite(b.position.y) ||
        !Number.isFinite(b.position.z) ||
        !Number.isFinite(b.velocity.x) ||
        !Number.isFinite(b.velocity.y) ||
        !Number.isFinite(b.velocity.z)
      ) {
        return {
          kind: 'unstable',
          time: this.time,
          message: `数值失稳：「${b.name}」出现非有限坐标或速度。请减小 Δt、增大软化长度，或恢复初始状态。`,
        }
      }
    }
    return null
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
        b.position.x * M_TO_SCENE,
        b.position.y * M_TO_SCENE,
        b.position.z * M_TO_SCENE,
      )
      if (arr.length > max) arr.splice(0, arr.length - max)
    }
  }

  sample(bodies: Body[], force = false) {
    const c = computeConservation(bodies, G, this.params.softening)
    this.snapshot = makeSnapshot(c, this.E0, bodies.length, this.diagnosticMeta())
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
      s.color = b.color
      s.t.push(this.time)
      s.speed.push(Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z))
      s.dist.push(Math.hypot(b.position.x, b.position.y, b.position.z))
      s.px.push(b.position.x)
      s.py.push(b.position.y)
      s.pz.push(b.position.z)
    }

    if (!force && this.metrics.length > MAX_METRICS) this.decimate()
    this.checkEnergyWatchdog()
  }

  private checkEnergyWatchdog() {
    const err = this.snapshot.energyError
    if (!Number.isFinite(err)) return
    this.warning =
      err > 0.1
        ? `相对能量误差已达 ${(err * 100).toFixed(2)}%，建议减小 Δt 或开启自适应步长`
        : null
  }

  /** 不追加采样点，只重算当前快照（载入实验/编辑后调用） */
  refreshSnapshot(bodies: Body[]) {
    const c = computeConservation(bodies, G, this.params.softening)
    this.snapshot = makeSnapshot(c, this.E0, bodies.length, this.diagnosticMeta())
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

  /** 清空指定天体的轨迹（编辑姿态后调用） */
  clearBodyTrail(id: string) {
    this.trails.delete(id)
    this.bodySeries.delete(id)
  }

  drainEvents(): ControllerEvent[] {
    if (!this.events.length) return []
    const out = this.events
    this.events = []
    return out
  }

  consumeStructureChange() {
    const change = this.lastStructureChange
    this.lastStructureChange = null
    return change
  }

  getBodySeries(id: string) {
    return this.bodySeries.get(id)
  }

  getAccumulator() {
    return this.accumulator
  }

  clearError() {
    this.error = null
    this.accumulator = 0
  }

  /** 恢复已保存实验的时间序列与基线 */
  restoreBaseline(E0: number, at: number, reason = '载入实验') {
    this.E0 = E0
    this.baselineAt = at
    this.baselineReason = reason
  }
}
