import type { Body, Vec3 } from '../types'
import { computeAccelerations } from './gravity'

/** 半步速度暂存区：按需扩容，避免每帧分配对象 */
const halfVel: Vec3[] = []

function ensureCapacity(n: number) {
  while (halfVel.length < n) halfVel.push({ x: 0, y: 0, z: 0 })
}

/**
 * Semi-implicit Euler（半隐式欧拉）：先更新速度，再用新速度更新位置。
 * 属于辛积分器的一种，对轨道问题比显式欧拉稳定得多，但能量长期仍有漂移。
 * 本项目将其作为"基础对照算法"。
 */
export function stepSemiImplicitEuler(bodies: Body[], dt: number, G: number, softening: number): number {
  const potential = computeAccelerations(bodies, G, softening)
  for (const b of bodies) {
    if (b.isStatic) continue
    b.velocity.x += b.acceleration.x * dt
    b.velocity.y += b.acceleration.y * dt
    b.velocity.z += b.acceleration.z * dt
    b.position.x += b.velocity.x * dt
    b.position.y += b.velocity.y * dt
    b.position.z += b.velocity.z * dt
  }
  return potential
}

/**
 * Velocity Verlet（速度 Verlet）：
 *   v(t+Δt/2) = v(t) + a(t)Δt/2
 *   r(t+Δt)   = r(t) + v(t+Δt/2)Δt
 *   v(t+Δt)   = v(t+Δt/2) + a(t+Δt)Δt/2
 *
 * 时间可逆、辛性质，长期观察能量误差远小于显式欧拉，是本项目默认积分器。
 */
export function stepVelocityVerlet(bodies: Body[], dt: number, G: number, softening: number): number {
  const n = bodies.length
  ensureCapacity(n)
  const potential = computeAccelerations(bodies, G, softening)

  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    const hv = halfVel[i]
    if (b.isStatic) {
      hv.x = 0
      hv.y = 0
      hv.z = 0
      continue
    }
    hv.x = b.velocity.x + 0.5 * b.acceleration.x * dt
    hv.y = b.velocity.y + 0.5 * b.acceleration.y * dt
    hv.z = b.velocity.z + 0.5 * b.acceleration.z * dt
    b.position.x += hv.x * dt
    b.position.y += hv.y * dt
    b.position.z += hv.z * dt
  }

  computeAccelerations(bodies, G, softening)

  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    const hv = halfVel[i]
    b.velocity.x = hv.x + 0.5 * b.acceleration.x * dt
    b.velocity.y = hv.y + 0.5 * b.acceleration.y * dt
    b.velocity.z = hv.z + 0.5 * b.acceleration.z * dt
  }
  return potential
}

/**
 * Leapfrog（KDK 蛙跳）：与 Velocity Verlet 在数学上等价，
 * 此处保留独立实现以便在界面上做算法对照与教学说明。
 */
export function stepLeapfrog(bodies: Body[], dt: number, G: number, softening: number): number {
  const n = bodies.length
  ensureCapacity(n)
  const potential = computeAccelerations(bodies, G, softening)

  // Kick：半步
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    const hv = halfVel[i]
    if (b.isStatic) {
      hv.x = 0
      hv.y = 0
      hv.z = 0
      continue
    }
    hv.x = b.velocity.x + 0.5 * b.acceleration.x * dt
    hv.y = b.velocity.y + 0.5 * b.acceleration.y * dt
    hv.z = b.velocity.z + 0.5 * b.acceleration.z * dt
  }
  // Drift：整步
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    const hv = halfVel[i]
    b.position.x += hv.x * dt
    b.position.y += hv.y * dt
    b.position.z += hv.z * dt
  }
  // 重新计算加速度
  computeAccelerations(bodies, G, softening)
  // Kick：半步
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    const hv = halfVel[i]
    b.velocity.x = hv.x + 0.5 * b.acceleration.x * dt
    b.velocity.y = hv.y + 0.5 * b.acceleration.y * dt
    b.velocity.z = hv.z + 0.5 * b.acceleration.z * dt
  }
  return potential
}

export type IntegratorStep = (
  bodies: Body[],
  dt: number,
  G: number,
  softening: number,
) => number

export const INTEGRATORS: Record<string, IntegratorStep> = {
  semiImplicit: stepSemiImplicitEuler,
  verlet: stepVelocityVerlet,
  leapfrog: stepLeapfrog,
}

export const INTEGRATOR_LABELS: Record<string, string> = {
  semiImplicit: 'Semi-implicit Euler',
  verlet: 'Velocity Verlet',
  leapfrog: 'Leapfrog (KDK)',
}
