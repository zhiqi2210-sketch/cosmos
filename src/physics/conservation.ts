import type { Body, SystemSnapshot, Vec3 } from '../types'
import { cross, length } from '../utils/math'

export interface ConservationState {
  K: number
  U: number
  E: number
  P: Vec3
  L: Vec3
}

/**
 * 系统守恒量：
 *   动能 K = Σ ½ m v²
 *   势能 U = -Σ_{i<j} G m_i m_j / r_ij
 *   机械能 E = K + U
 *   动量 P = Σ m v
 *   角动量 L = Σ r × m v
 *
 * 势能若已由引力循环计算，可通过 potential 传入以避免重复 O(n²) 计算。
 */
export function computeConservation(
  bodies: Body[],
  G: number,
  softening: number,
  potential?: number,
): ConservationState {
  let K = 0
  let Px = 0
  let Py = 0
  let Pz = 0
  let Lx = 0
  let Ly = 0
  let Lz = 0

  for (const b of bodies) {
    const m = b.mass
    const v = b.velocity
    const r = b.position
    const v2 = v.x * v.x + v.y * v.y + v.z * v.z
    K += 0.5 * m * v2
    Px += m * v.x
    Py += m * v.y
    Pz += m * v.z
    Lx += r.y * m * v.z - r.z * m * v.y
    Ly += r.z * m * v.x - r.x * m * v.z
    Lz += r.x * m * v.y - r.y * m * v.x
  }

  let U = potential
  if (U === undefined) {
    U = 0
    const eps2 = softening * softening
    for (let i = 0; i < bodies.length; i++) {
      const bi = bodies[i]
      for (let j = i + 1; j < bodies.length; j++) {
        const bj = bodies[j]
        const dx = bj.position.x - bi.position.x
        const dy = bj.position.y - bi.position.y
        const dz = bj.position.z - bi.position.z
        const r2 = dx * dx + dy * dy + dz * dz + eps2
        U -= (G * bi.mass * bj.mass) / Math.sqrt(r2)
      }
    }
  }

  return { K, U, E: K + U, P: { x: Px, y: Py, z: Pz }, L: { x: Lx, y: Ly, z: Lz } }
}

export interface SnapshotMeta {
  effectiveDt?: number
  stepsLastFrame?: number
  stepsPerSecond?: number
  throttled?: boolean
}

/** 组装用于 UI 的系统快照（含相对能量误差与运行诊断） */
export function makeSnapshot(
  state: ConservationState,
  E0: number,
  bodyCount: number,
  meta: SnapshotMeta = {},
): SystemSnapshot {
  const denom = Math.abs(E0) > 0 ? Math.abs(E0) : 1
  return {
    K: state.K,
    U: state.U,
    E: state.E,
    Px: state.P.x,
    Py: state.P.y,
    Pz: state.P.z,
    Lx: state.L.x,
    Ly: state.L.y,
    Lz: state.L.z,
    energyError: Math.abs(state.E - E0) / denom,
    energyDrift: state.E - E0,
    E0,
    bodyCount,
    effectiveDt: meta.effectiveDt ?? 0,
    stepsLastFrame: meta.stepsLastFrame ?? 0,
    stepsPerSecond: meta.stepsPerSecond ?? 0,
    throttled: meta.throttled ?? false,
  }
}

export const momentumMagnitude = (s: SystemSnapshot) =>
  Math.hypot(s.Px, s.Py, s.Pz)

export const angularMomentumMagnitude = (s: SystemSnapshot) =>
  Math.hypot(s.Lx, s.Ly, s.Lz)

/** 单个天体的动能与势能（用于检查器） */
export function bodyEnergies(body: Body, others: Body[], G: number, softening: number) {
  const v2 =
    body.velocity.x ** 2 + body.velocity.y ** 2 + body.velocity.z ** 2
  const kinetic = 0.5 * body.mass * v2
  let potential = 0
  const eps2 = softening * softening
  for (const o of others) {
    if (o === body) continue
    const dx = o.position.x - body.position.x
    const dy = o.position.y - body.position.y
    const dz = o.position.z - body.position.z
    const r2 = dx * dx + dy * dy + dz * dz + eps2
    potential -= (G * body.mass * o.mass) / Math.sqrt(r2)
  }
  return { kinetic, potential, total: kinetic + potential }
}

/** 天体相对系统质心的角动量 */
export function bodyAngularMomentum(body: Body, centerOfMass: Vec3) {
  const rx = body.position.x - centerOfMass.x
  const ry = body.position.y - centerOfMass.y
  const rz = body.position.z - centerOfMass.z
  const m = body.mass
  return cross({ x: rx, y: ry, z: rz }, { x: body.velocity.x * m, y: body.velocity.y * m, z: body.velocity.z * m })
}

export function centerOfMass(bodies: Body[]): Vec3 {
  let M = 0
  let x = 0
  let y = 0
  let z = 0
  for (const b of bodies) {
    M += b.mass
    x += b.position.x * b.mass
    y += b.position.y * b.mass
    z += b.position.z * b.mass
  }
  if (M === 0) return { x: 0, y: 0, z: 0 }
  return { x: x / M, y: y / M, z: z / M }
}

export const vectorLength = length
