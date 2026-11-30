import type { Body, ForceEval, GravityModel } from '../types'
import { computeAccelerationsBarnesHut } from './barnesHut'

export interface PairForce {
  /** 作用于 a 的力（N） */
  fx: number
  fy: number
  fz: number
  /** 作用于 b 的力（N） */
  gbx: number
  gby: number
  gbz: number
  /** 距离 m（不含软化） */
  distance: number
  /** 势能 J */
  potential: number
}

/**
 * 一对天体之间的引力（牛顿第三定律严格对称）
 * F_ab = G m_a m_b (r_b - r_a) / |r_b - r_a|³
 * 软化形式：分母使用 (|d|² + ε²)^{3/2}，与势能 -G m_a m_b / sqrt(|d|²+ε²) 一致。
 */
export function pairForce(a: Body, b: Body, G: number, softening: number): PairForce {
  const dx = b.position.x - a.position.x
  const dy = b.position.y - a.position.y
  const dz = b.position.z - a.position.z
  const r2 = dx * dx + dy * dy + dz * dz
  const r = Math.sqrt(r2)
  const eps2 = softening * softening
  const s2 = r2 + eps2
  const invS = 1 / Math.sqrt(s2)
  const invS3 = invS / s2
  const k = G * a.mass * b.mass * invS3
  return {
    fx: k * dx,
    fy: k * dy,
    fz: k * dz,
    gbx: -k * dx,
    gby: -k * dy,
    gbz: -k * dz,
    distance: r,
    potential: -G * a.mass * b.mass * invS,
  }
}

/**
 * 直接求和：成对对称累加，严格满足牛顿第三定律。
 * 同时返回诊断量（最小间距、最小动力学时间、最大加速度），
 * 供自适应步长与稳定性监视使用。
 */
export function computeAccelerationsDirect(
  bodies: Body[],
  G: number,
  softening: number,
): ForceEval {
  const n = bodies.length
  const eps2 = softening * softening
  for (let i = 0; i < n; i++) {
    const a = bodies[i].acceleration
    a.x = 0
    a.y = 0
    a.z = 0
  }
  let potential = 0
  let minPairDistance = Infinity
  let minPairTimescale = Infinity
  let pairs = 0

  for (let i = 0; i < n; i++) {
    const bi = bodies[i]
    const pi = bi.position
    const ai = bi.acceleration
    const mi = bi.mass
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j]
      const pj = bj.position
      const dx = pj.x - pi.x
      const dy = pj.y - pi.y
      const dz = pj.z - pi.z
      const dr2 = dx * dx + dy * dy + dz * dz
      const r2 = dr2 + eps2
      const invR = 1 / Math.sqrt(r2)
      const invR3 = invR / r2
      const g = G * invR3
      const mj = bj.mass
      pairs++

      const fx = g * mj * dx
      const fy = g * mj * dy
      const fz = g * mj * dz
      ai.x += fx
      ai.y += fy
      ai.z += fz

      const aj = bj.acceleration
      aj.x -= g * mi * dx
      aj.y -= g * mi * dy
      aj.z -= g * mi * dz

      potential -= G * mi * mj * invR

      // 近距离诊断（不含软化，用于动力学时间尺度）
      const d = Math.sqrt(dr2)
      if (d < minPairDistance) minPairDistance = d
      const mu = mi + mj
      if (d > 0 && mu > 0) {
        const tau = Math.sqrt((d * d * d) / (G * mu))
        if (tau < minPairTimescale) minPairTimescale = tau
      }
    }
  }

  let maxAcceleration = 0
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    if (b.isStatic) continue
    const a = Math.hypot(b.acceleration.x, b.acceleration.y, b.acceleration.z)
    if (a > maxAcceleration) maxAcceleration = a
  }

  return {
    potential,
    minPairDistance: Number.isFinite(minPairDistance) ? minPairDistance : -1,
    minPairTimescale: Number.isFinite(minPairTimescale) ? minPairTimescale : -1,
    maxAcceleration,
    nodesVisited: pairs,
  }
}

export interface ForceOptions {
  model?: GravityModel
  theta?: number
  /** 低于该天体数时即使选了 Barnes–Hut 也用直接求和（树的开销不值） */
  barnesHutThreshold?: number
}

/**
 * 统一力入口：根据参数选择直接求和或 Barnes–Hut。
 */
export function computeAccelerations(
  bodies: Body[],
  G: number,
  softening: number,
  opts: ForceOptions = {},
): ForceEval {
  const model = opts.model ?? 'direct'
  const threshold = opts.barnesHutThreshold ?? 24
  if (model === 'barnesHut' && bodies.length >= threshold) {
    return computeAccelerationsBarnesHut(bodies, G, softening, opts.theta ?? 0.5)
  }
  return computeAccelerationsDirect(bodies, G, softening)
}

/** 单天体加速度（仅用于检查器展示，不影响主循环） */
export function accelerationOn(body: Body, bodies: Body[], G: number, softening: number) {
  let ax = 0
  let ay = 0
  let az = 0
  const eps2 = softening * softening
  for (const other of bodies) {
    if (other === body) continue
    const dx = other.position.x - body.position.x
    const dy = other.position.y - body.position.y
    const dz = other.position.z - body.position.z
    const r2 = dx * dx + dy * dy + dz * dz + eps2
    const invR3 = 1 / (r2 * Math.sqrt(r2))
    const g = G * other.mass * invR3
    ax += g * dx
    ay += g * dy
    az += g * dz
  }
  return { x: ax, y: ay, z: az }
}
