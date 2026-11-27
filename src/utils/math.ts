import type { Vec3 } from '../types'

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z })
export const cloneV3 = (v: Vec3): Vec3 => ({ x: v.x, y: v.y, z: v.z })

export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z })
export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
export const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s })

export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z

export const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})

export const length = (a: Vec3) => Math.hypot(a.x, a.y, a.z)

export const distance = (a: Vec3, b: Vec3) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

export const normalize = (a: Vec3): Vec3 => {
  const l = length(a)
  if (l < 1e-30) return { x: 0, y: 0, z: 0 }
  return { x: a.x / l, y: a.y / l, z: a.z / l }
}

/** 线性插值（就地写入 out，避免分配） */
export function lerpV3(out: Vec3, a: Vec3, b: Vec3, t: number) {
  out.x = a.x + (b.x - a.x) * t
  out.y = a.y + (b.y - a.y) * t
  out.z = a.z + (b.z - a.z) * t
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** 将向量旋转至目标方向附近（用于引力透镜的视线方向偏折） */
export function rotateTowards(v: Vec3, targetDir: Vec3, angleRad: number): Vec3 {
  const axis = cross(v, targetDir)
  const axisLen = length(axis)
  if (axisLen < 1e-9) return cloneV3(v)
  const k = scale(axis, 1 / axisLen)
  const cosA = Math.cos(angleRad)
  const sinA = Math.sin(angleRad)
  // Rodrigues 旋转公式
  const kxv = cross(k, v)
  const kxkv = cross(k, kxv)
  return {
    x: v.x * cosA + kxv.x * sinA + kxkv.x * (1 - cosA),
    y: v.y * cosA + kxv.y * sinA + kxkv.y * (1 - cosA),
    z: v.z * cosA + kxv.z * sinA + kxkv.z * (1 - cosA),
  }
}

/** 带种子的伪随机数生成器（mulberry32） */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 生成随机单位向量 */
export function randomUnitVector(rand: () => number): Vec3 {
  const z = rand() * 2 - 1
  const phi = rand() * Math.PI * 2
  const r = Math.sqrt(Math.max(0, 1 - z * z))
  return { x: r * Math.cos(phi), y: z, z: r * Math.sin(phi) }
}
