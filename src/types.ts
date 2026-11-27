/**
 * COSMOS 全局类型定义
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

export type IntegratorType = 'verlet' | 'leapfrog' | 'semiImplicit'

export type CollisionMode = 'none' | 'merge' | 'elastic'

export type Mode = 'universe' | 'twoBody' | 'threeBody' | 'collision' | 'blackhole'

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
  E0: number
  bodyCount: number
}

export interface EngineParams {
  dt: number
  integrator: IntegratorType
  softening: number
  collisionMode: CollisionMode
  trailLength: number
  trailEvery: number
  sampleEvery: number
  maxStepsPerFrame: number
}

export interface ExperimentRecord {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  mode: Mode
  params: EngineParams
  /** 模拟速度（天/秒） */
  speed: number
  bodies: Body[]
  initialBodies: Body[]
  simTime: number
  metrics: MetricSample[]
  thumbnail?: string
}

export interface CollisionEvent {
  kind: 'merge' | 'elastic'
  aId: string
  bId: string
  aName: string
  bName: string
  time: number
  mergedInto?: string
}

export interface Toast {
  id: number
  title: string
  detail?: string
  tone: 'info' | 'success' | 'warning' | 'danger'
}
