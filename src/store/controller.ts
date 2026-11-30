import { DEFAULT_DT, DEFAULT_SOFTENING } from '../physics/constants'
import { SimulationController } from '../physics/engine'
import type { EngineParams } from '../types'

export const DEFAULT_PARAMS: EngineParams = {
  dt: DEFAULT_DT,
  integrator: 'verlet',
  softening: DEFAULT_SOFTENING,
  collisionMode: 'merge',
  restitution: 1,
  collisionThreshold: 0.9,
  adaptive: false,
  adaptiveEta: 0.02,
  gravityModel: 'direct',
  theta: 0.5,
  maxStepsPerFrame: 4000,
  stepBudgetMs: 12,
  trailLength: 420,
  trailEvery: 2,
  sampleEvery: 20,
}

/** 兼容 v1 实验记录（缺少 v2 字段时补默认值） */
export function normalizeParams(input: Partial<EngineParams> | undefined): EngineParams {
  return { ...DEFAULT_PARAMS, ...(input ?? {}) }
}

/** 全局唯一的模拟控制器（物理状态直接挂在 store 的 body 引用上） */
export const controller = new SimulationController(DEFAULT_PARAMS)
