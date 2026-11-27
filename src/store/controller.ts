import { DEFAULT_DT, DEFAULT_SOFTENING } from '../physics/constants'
import { SimulationController } from '../physics/engine'
import type { EngineParams } from '../types'

export const DEFAULT_PARAMS: EngineParams = {
  dt: DEFAULT_DT,
  integrator: 'verlet',
  softening: DEFAULT_SOFTENING,
  collisionMode: 'merge',
  trailLength: 420,
  trailEvery: 2,
  sampleEvery: 20,
  maxStepsPerFrame: 1200,
}

/** 全局唯一的模拟控制器（物理状态直接挂在 store 的 body 引用上） */
export const controller = new SimulationController(DEFAULT_PARAMS)
