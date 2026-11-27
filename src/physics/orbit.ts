import { G, AU_TO_SCENE, AU } from './constants'
import type { Body } from '../types'

const M_TO_SCENE = AU_TO_SCENE / AU

export interface OrbitSolution {
  /** 场景坐标点（已按 AU_TO_SCENE 缩放） */
  points: Array<[number, number, number]>
  a: number
  e: number
  /** 半长轴 AU（双曲线为负） */
  aAU: number
  period: number | null
  kind: 'ellipse' | 'hyperbola' | 'parabolic'
  periapsis: number
  apoapsis: number | null
  mu: number
  inc: number
}

/**
 * 密切轨道根数（osculating elements）
 * 以 primary 为中心天体，把当前的位置/速度视作二体问题，解出瞬时开普勒轨道。
 * 在强 N 体体系中这只是瞬时近似，但它是真实计算结果，不是预设动画。
 */
export function solveOsculatingOrbit(
  body: Body,
  primary: Body,
  samples = 180,
): OrbitSolution | null {
  const mu = G * (primary.mass + body.mass)
  if (!(mu > 0)) return null

  const rx = body.position.x - primary.position.x
  const ry = body.position.y - primary.position.y
  const rz = body.position.z - primary.position.z
  const vx = body.velocity.x - primary.velocity.x
  const vy = body.velocity.y - primary.velocity.y
  const vz = body.velocity.z - primary.velocity.z

  const r = Math.hypot(rx, ry, rz)
  if (r < 1e-6) return null
  const v2 = vx * vx + vy * vy + vz * vz
  const rv = rx * vx + ry * vy + rz * vz

  // h = r × v
  const hx = ry * vz - rz * vy
  const hy = rz * vx - rx * vz
  const hz = rx * vy - ry * vx
  const hMag = Math.hypot(hx, hy, hz)
  if (hMag < 1e-9) return null

  // e = ((v² - μ/r) r - (r·v) v) / μ
  const ex = ((v2 - mu / r) * rx - rv * vx) / mu
  const ey = ((v2 - mu / r) * ry - rv * vy) / mu
  const ez = ((v2 - mu / r) * rz - rv * vz) / mu
  const e = Math.hypot(ex, ey, ez)

  const energy = v2 / 2 - mu / r
  const a = -mu / (2 * energy)
  const p = (hMag * hMag) / mu

  // 近点方向 P，轨道面内垂直方向 Q
  let px: number, py: number, pz: number
  if (e > 1e-8) {
    px = ex / e
    py = ey / e
    pz = ez / e
  } else {
    px = rx / r
    py = ry / r
    pz = rz / r
  }
  const hnx = hx / hMag
  const hny = hy / hMag
  const hnz = hz / hMag
  // Q = h × P
  const qx = hny * pz - hnz * py
  const qy = hnz * px - hnx * pz
  const qz = hnx * py - hny * px

  const kind: OrbitSolution['kind'] = e < 1 - 1e-9 ? 'ellipse' : e > 1 + 1e-9 ? 'hyperbola' : 'parabolic'
  let thetaMax = Math.PI
  if (kind === 'hyperbola') thetaMax = Math.acos(-1 / e) - 0.12
  else if (kind === 'parabolic') thetaMax = Math.PI - 0.15

  const points: Array<[number, number, number]> = []
  const N = samples
  for (let i = 0; i <= N; i++) {
    const th = -thetaMax + (2 * thetaMax * i) / N
    const denom = 1 + e * Math.cos(th)
    if (denom <= 1e-6) continue
    const rad = p / denom
    if (!Number.isFinite(rad) || rad < 0) continue
    const cx = Math.cos(th) * rad
    const sx = Math.sin(th) * rad
    points.push([
      (px * cx + qx * sx) * M_TO_SCENE,
      (py * cx + qy * sx) * M_TO_SCENE,
      (pz * cx + qz * sx) * M_TO_SCENE,
    ])
  }

  const periapsis = kind === 'ellipse' ? a * (1 - e) : p / (1 + e)
  const apoapsis = kind === 'ellipse' ? a * (1 + e) : null
  const period = kind === 'ellipse' && a > 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : null
  // 参考平面为 XZ（法线 +Y），倾角 = 角动量与 +Y 的夹角
  const inc = Math.acos(Math.max(-1, Math.min(1, hny))) * (180 / Math.PI)

  return {
    points,
    a,
    e,
    aAU: a / AU,
    period,
    kind,
    periapsis,
    apoapsis,
    mu,
    inc,
  }
}

/** 找系统中最主要的质量中心天体（用于密切轨道参考系） */
export function findPrimary(body: Body, bodies: Body[]): Body | null {
  let best: Body | null = null
  let bestMass = 0
  for (const b of bodies) {
    if (b.id === body.id) continue
    if (b.mass > bestMass) {
      bestMass = b.mass
      best = b
    }
  }
  return best
}
