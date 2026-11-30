import type { Body, ForceEval, IntegratorType } from '../types'
import { computeAccelerations, type ForceOptions } from './gravity'

/* ------------------------------------------------------------------ *
 * 暂存区：按需扩容，避免每步分配对象造成 GC 抖动
 * ------------------------------------------------------------------ */
type V3 = { x: number; y: number; z: number }
const halfVel: V3[] = []
const rkPos: V3[] = []
const rkVel: V3[] = []
const rkA1: V3[] = []
const rkA2: V3[] = []
const rkA3: V3[] = []
const rkA4: V3[] = []

function ensure(len: number, arr: V3[]) {
  while (arr.length < len) arr.push({ x: 0, y: 0, z: 0 })
}

function ensureCapacity(n: number) {
  ensure(n, halfVel)
  ensure(n, rkPos)
  ensure(n, rkVel)
  ensure(n, rkA1)
  ensure(n, rkA2)
  ensure(n, rkA3)
  ensure(n, rkA4)
}

function saveAcceleration(bodies: Body[], target: V3[]) {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i].acceleration
    target[i].x = a.x
    target[i].y = a.y
    target[i].z = a.z
  }
}

function minPositive(a: number, b: number): number {
  if (a <= 0) return b
  if (b <= 0) return a
  return Math.min(a, b)
}

/**
 * Semi-implicit Euler（半隐式欧拉）：先更新速度，再用新速度更新位置。
 * 一阶辛积分器，比显式欧拉稳定，但能量长期仍会漂移 —— 作为对照算法保留。
 */
export function stepSemiImplicitEuler(
  bodies: Body[],
  dt: number,
  G: number,
  softening: number,
  opts?: ForceOptions,
): ForceEval {
  const result = computeAccelerations(bodies, G, softening, opts)
  for (const b of bodies) {
    if (b.isStatic) continue
    b.velocity.x += b.acceleration.x * dt
    b.velocity.y += b.acceleration.y * dt
    b.velocity.z += b.acceleration.z * dt
    b.position.x += b.velocity.x * dt
    b.position.y += b.velocity.y * dt
    b.position.z += b.velocity.z * dt
  }
  return result
}

/**
 * Velocity Verlet（速度 Verlet）：
 *   v(t+dt/2) = v(t) + a(t)dt/2
 *   r(t+dt)   = r(t) + v(t+dt/2)dt
 *   v(t+dt)   = v(t+dt/2) + a(t+dt)dt/2
 * 时间可逆、辛，长期能量误差远小于显式欧拉，是本项目默认积分器。
 */
export function stepVelocityVerlet(
  bodies: Body[],
  dt: number,
  G: number,
  softening: number,
  opts?: ForceOptions,
): ForceEval {
  const n = bodies.length
  ensureCapacity(n)
  const first = computeAccelerations(bodies, G, softening, opts)

  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    const hv = halfVel[i]
    if (b.isStatic) {
      hv.x = hv.y = hv.z = 0
      continue
    }
    hv.x = b.velocity.x + 0.5 * b.acceleration.x * dt
    hv.y = b.velocity.y + 0.5 * b.acceleration.y * dt
    hv.z = b.velocity.z + 0.5 * b.acceleration.z * dt
    b.position.x += hv.x * dt
    b.position.y += hv.y * dt
    b.position.z += hv.z * dt
  }

  const second = computeAccelerations(bodies, G, softening, opts)

  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    const hv = halfVel[i]
    b.velocity.x = hv.x + 0.5 * b.acceleration.x * dt
    b.velocity.y = hv.y + 0.5 * b.acceleration.y * dt
    b.velocity.z = hv.z + 0.5 * b.acceleration.z * dt
  }
  return {
    ...second,
    potential: 0.5 * (first.potential + second.potential),
    minPairDistance: minPositive(first.minPairDistance, second.minPairDistance),
    minPairTimescale: minPositive(first.minPairTimescale, second.minPairTimescale),
  }
}

/**
 * Leapfrog（KDK 蛙跳）：与 Velocity Verlet 数学等价。
 * 保留独立实现，便于在界面上做算法对照与教学演示。
 */
export function stepLeapfrog(
  bodies: Body[],
  dt: number,
  G: number,
  softening: number,
  opts?: ForceOptions,
): ForceEval {
  const n = bodies.length
  ensureCapacity(n)
  const first = computeAccelerations(bodies, G, softening, opts)

  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    const hv = halfVel[i]
    if (b.isStatic) {
      hv.x = hv.y = hv.z = 0
      continue
    }
    hv.x = b.velocity.x + 0.5 * b.acceleration.x * dt
    hv.y = b.velocity.y + 0.5 * b.acceleration.y * dt
    hv.z = b.velocity.z + 0.5 * b.acceleration.z * dt
  }
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    const hv = halfVel[i]
    b.position.x += hv.x * dt
    b.position.y += hv.y * dt
    b.position.z += hv.z * dt
  }
  const second = computeAccelerations(bodies, G, softening, opts)
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    const hv = halfVel[i]
    b.velocity.x = hv.x + 0.5 * b.acceleration.x * dt
    b.velocity.y = hv.y + 0.5 * b.acceleration.y * dt
    b.velocity.z = hv.z + 0.5 * b.acceleration.z * dt
  }
  return {
    ...second,
    potential: 0.5 * (first.potential + second.potential),
    minPairDistance: minPositive(first.minPairDistance, second.minPairDistance),
    minPairTimescale: minPositive(first.minPairTimescale, second.minPairTimescale),
  }
}

/**
 * 经典四阶 Runge-Kutta（RK4）。
 * 非辛积分器，短期精度极高（局部误差 O(dt^5)），长期能量会单调漂移，
 * 适合与 Verlet 对照，理解「精度高不等于长期稳定」。
 */
export function stepRK4(
  bodies: Body[],
  dt: number,
  G: number,
  softening: number,
  opts?: ForceOptions,
): ForceEval {
  const n = bodies.length
  ensureCapacity(n)

  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    rkPos[i].x = b.position.x
    rkPos[i].y = b.position.y
    rkPos[i].z = b.position.z
    rkVel[i].x = b.velocity.x
    rkVel[i].y = b.velocity.y
    rkVel[i].z = b.velocity.z
  }

  // k1
  const k1 = computeAccelerations(bodies, G, softening, opts)
  saveAcceleration(bodies, rkA1)

  // k2
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    b.position.x = rkPos[i].x + rkVel[i].x * dt * 0.5
    b.position.y = rkPos[i].y + rkVel[i].y * dt * 0.5
    b.position.z = rkPos[i].z + rkVel[i].z * dt * 0.5
    b.velocity.x = rkVel[i].x + rkA1[i].x * dt * 0.5
    b.velocity.y = rkVel[i].y + rkA1[i].y * dt * 0.5
    b.velocity.z = rkVel[i].z + rkA1[i].z * dt * 0.5
  }
  computeAccelerations(bodies, G, softening, opts)
  saveAcceleration(bodies, rkA2)

  // k3
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    b.position.x = rkPos[i].x + (rkVel[i].x + rkA2[i].x * dt * 0.5) * dt * 0.5
    b.position.y = rkPos[i].y + (rkVel[i].y + rkA2[i].y * dt * 0.5) * dt * 0.5
    b.position.z = rkPos[i].z + (rkVel[i].z + rkA2[i].z * dt * 0.5) * dt * 0.5
    b.velocity.x = rkVel[i].x + rkA2[i].x * dt * 0.5
    b.velocity.y = rkVel[i].y + rkA2[i].y * dt * 0.5
    b.velocity.z = rkVel[i].z + rkA2[i].z * dt * 0.5
  }
  computeAccelerations(bodies, G, softening, opts)
  saveAcceleration(bodies, rkA3)

  // k4
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    b.position.x = rkPos[i].x + (rkVel[i].x + rkA3[i].x * dt) * dt
    b.position.y = rkPos[i].y + (rkVel[i].y + rkA3[i].y * dt) * dt
    b.position.z = rkPos[i].z + (rkVel[i].z + rkA3[i].z * dt) * dt
    b.velocity.x = rkVel[i].x + rkA3[i].x * dt
    b.velocity.y = rkVel[i].y + rkA3[i].y * dt
    b.velocity.z = rkVel[i].z + rkA3[i].z * dt
  }
  const k4 = computeAccelerations(bodies, G, softening, opts)
  saveAcceleration(bodies, rkA4)

  // 加权组合
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    const v1x = rkVel[i].x + rkA1[i].x * dt * 0.5
    const v1y = rkVel[i].y + rkA1[i].y * dt * 0.5
    const v1z = rkVel[i].z + rkA1[i].z * dt * 0.5
    const v2x = rkVel[i].x + rkA2[i].x * dt * 0.5
    const v2y = rkVel[i].y + rkA2[i].y * dt * 0.5
    const v2z = rkVel[i].z + rkA2[i].z * dt * 0.5
    const v3x = rkVel[i].x + rkA3[i].x * dt
    const v3y = rkVel[i].y + rkA3[i].y * dt
    const v3z = rkVel[i].z + rkA3[i].z * dt

    b.position.x = rkPos[i].x + (dt / 6) * (rkVel[i].x + 2 * v1x + 2 * v2x + v3x)
    b.position.y = rkPos[i].y + (dt / 6) * (rkVel[i].y + 2 * v1y + 2 * v2y + v3y)
    b.position.z = rkPos[i].z + (dt / 6) * (rkVel[i].z + 2 * v1z + 2 * v2z + v3z)
    b.velocity.x = rkVel[i].x + (dt / 6) * (rkA1[i].x + 2 * rkA2[i].x + 2 * rkA3[i].x + rkA4[i].x)
    b.velocity.y = rkVel[i].y + (dt / 6) * (rkA1[i].y + 2 * rkA2[i].y + 2 * rkA3[i].y + rkA4[i].y)
    b.velocity.z = rkVel[i].z + (dt / 6) * (rkA1[i].z + 2 * rkA2[i].z + 2 * rkA3[i].z + rkA4[i].z)
  }
  // 加速度回填为末态（k4）
  for (let i = 0; i < n; i++) {
    bodies[i].acceleration.x = rkA4[i].x
    bodies[i].acceleration.y = rkA4[i].y
    bodies[i].acceleration.z = rkA4[i].z
  }

  return {
    ...k4,
    potential: 0.5 * (k1.potential + k4.potential),
    minPairDistance: minPositive(k1.minPairDistance, k4.minPairDistance),
    minPairTimescale: minPositive(k1.minPairTimescale, k4.minPairTimescale),
  }
}

export type IntegratorStep = (
  bodies: Body[],
  dt: number,
  G: number,
  softening: number,
  opts?: ForceOptions,
) => ForceEval

export const INTEGRATORS: Record<IntegratorType, IntegratorStep> = {
  semiImplicit: stepSemiImplicitEuler,
  verlet: stepVelocityVerlet,
  leapfrog: stepLeapfrog,
  rk4: stepRK4,
}

export const INTEGRATOR_LABELS: Record<IntegratorType, string> = {
  semiImplicit: 'Semi-implicit Euler',
  verlet: 'Velocity Verlet',
  leapfrog: 'Leapfrog (KDK)',
  rk4: 'Runge-Kutta 4',
}
