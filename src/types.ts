/**
 * COSMOS v2 全局类型定义
 * 物理引擎内部统一使用 SI 单位制：
 *   质量 kg · 距离 m · 时间 s · 速度 m/s · 加速度 m/s² · 能量 J
 */

export type Vec3 = { x: number; y: number; z: number }

export type BodyType =
  | 'star'
  | 'planet'
  | 'moon'
  | 'asteroid'
  | 'comet'
  | 'blackhole'

export type IntegratorType = 'verlet' | 'leapfrog' | 'semiImplicit' | 'rk4'

/** 碰撞模型：关闭 / 完全非弹性合并 / 完全非弹性（保留两体，速度相同）/ 弹性（恢复系数可调） */
export type CollisionMode = 'none' | 'merge' | 'inelastic' | 'elastic'

/** 引力求解器：直接求和 O(N²) / Barnes–Hut 八叉树 O(N log N) */
export type GravityModel = 'direct' | 'barnesHut'

export type Mode = 'universe' | 'twoBody' | 'threeBody' | 'collision' | 'blackhole'

export type ViewMode = 'perspective' | 'top'

export interface Body {
  id: string
  name: string
  type: BodyType
  /** 质量 kg */
  mass: number
  /** 半径 m */
  radius: number
  position: Vec3
  velocity: Vec3
  acceleration: Vec3
  /** 十六进制颜色 */
  color: string
  /** 平均密度 kg/m³（由质量与半径推导，创建时写入） */
  density: number
  /** 是否为固定不动的天体（例如实验中的中心恒星） */
  isStatic: boolean
  /** 是否参与碰撞检测 */
  collisionEnabled: boolean
  /** 恒星光度（太阳光度为 1），非恒星为 0 */
  luminosity: number
  /** 程序化纹理种子 */
  seed: number
}

export interface MetricSample {
  /** 模拟时间 s */
  t: number
  /** 动能 J */
  K: number
  /** 势能 J */
  U: number
  /** 机械能 J */
  E: number
  /** 总动量 kg·m/s */
  Px: number
  Py: number
  Pz: number
  /** 总角动量 kg·m²/s */
  Lx: number
  Ly: number
  Lz: number
}

export interface BodySeries {
  id: string
  name: string
  color: string
  t: number[]
  speed: number[]
  dist: number[]
  px: number[]
  py: number[]
  pz: number[]
}

export interface SystemSnapshot {
  K: number
  U: number
  E: number
  Px: number
  Py: number
  Pz: number
  Lx: number
  Ly: number
  Lz: number
  /** 相对能量误差 |E - E₀| / |E₀| */
  energyError: number
  /** 当前机械能相对基线的绝对漂移（J），非弹性碰撞后仍可观测 */
  energyDrift: number
  E0: number
  bodyCount: number
  /** 有效步长（自适应时 < 设定 dt） */
  effectiveDt: number
  /** 最近一次推进的积分步数 */
  stepsLastFrame: number
  /** 每秒实际完成的积分步数 */
  stepsPerSecond: number
  /** 帧预算受限（请求的时间未算完） */
  throttled: boolean
}

export interface EngineParams {
  /** 设定时间步长 s */
  dt: number
  integrator: IntegratorType
  /** Plummer 软化长度 m */
  softening: number
  collisionMode: CollisionMode
  /** 弹性/非弹性碰撞恢复系数 0–1（merge 不使用） */
  restitution: number
  /** 碰撞判定阈值：中心距离 < (r1+r2) * threshold */
  collisionThreshold: number
  /** 自适应步长：按最短动力学时间缩小实际步长 */
  adaptive: boolean
  /** 自适应安全系数 η（0.005–0.2） */
  adaptiveEta: number
  gravityModel: GravityModel
  /** Barnes–Hut 张开角 θ（0.2–1.2） */
  theta: number
  /** 每个物理帧最多积分步数 */
  maxStepsPerFrame: number
  /** 每个物理帧的计算预算 ms（超预算则本帧停止推进） */
  stepBudgetMs: number
  trailLength: number
  trailEvery: number
  sampleEvery: number
}

export interface ExperimentRecord {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /** 记录格式版本，v1 记录缺省视为 1 */
  schemaVersion?: number
  mode: Mode
  params: EngineParams
  /** 模拟速度（天/秒） */
  speed: number
  bodies: Body[]
  initialBodies: Body[]
  simTime: number
  metrics: MetricSample[]
  /** 能量基线（J），恢复实验时用于误差曲线连续性 */
  baselineEnergy?: number
  description?: string
  tags?: string[]
  thumbnail?: string
}

export interface CollisionEvent {
  kind: 'merge' | 'elastic' | 'inelastic'
  aId: string
  bId: string
  aName: string
  bName: string
  time: number
  mergedInto?: string
  /** 碰撞前相对速度 m/s */
  relativeSpeed?: number
}

export interface Toast {
  id: number
  title: string
  detail?: string
  tone: 'info' | 'success' | 'warning' | 'danger'
}

/** 引擎一次力计算的诊断信息 */
export interface ForceEval {
  potential: number
  /** 任意两体间最小距离 m（BH 模式下为 -1，表示未逐对统计） */
  minPairDistance: number
  /** 最小两体动力学时间 sqrt(d³/(G(m1+m2))) s（-1 表示未统计） */
  minPairTimescale: number
  /** 全系统最大加速度 m/s² */
  maxAcceleration: number
  /** 参与计算的源数量（BH 模式下为访问的树节点数） */
  nodesVisited: number
}

/** 数值失稳 / 非法状态 */
export interface SimError {
  message: string
  time: number
  kind: 'unstable' | 'invalid' | 'collision'
}
