/**
 * 物理常量与单位换算（SI 基准）
 * 数值来源：IAU 2015 Resolution B3 / CODATA 2018 / NASA Planetary Fact Sheet
 */
export const G = 6.6743e-11 // m³/(kg·s²)

export const AU = 1.495978707e11 // m
export const SOLAR_MASS = 1.98847e30 // kg
export const SOLAR_RADIUS = 6.957e8 // m
export const SOLAR_LUMINOSITY = 3.828e26 // W

export const EARTH_MASS = 5.97237e24 // kg
export const EARTH_RADIUS = 6.371e6 // m

export const C_LIGHT = 299792458 // m/s
export const YEAR = 365.25636 // 天（恒星年）
export const DAY = 86400 // s

export const JUPITER_MASS = 1.8982e27
export const JUPITER_RADIUS = 6.9911e7

/** 默认时间步长（秒）：1 小时，适合内太阳系尺度 */
export const DEFAULT_DT = 3600
/** 默认软化长度（米）：约 0.001 AU，仅用于避免数值奇异 */
export const DEFAULT_SOFTENING = 1.496e8

/** 场景比例：1 AU 对应的 Three.js 世界单位数 */
export const AU_TO_SCENE = 34
/** 米 → 场景单位 */
export const M_TO_SCENE = AU_TO_SCENE / AU

export const sceneFromMeters = (m: number) => m / AU * AU_TO_SCENE
export const metersFromScene = (s: number) => (s / AU_TO_SCENE) * AU

/** 物理半径（m）→ 视觉半径（场景单位）。非线性压缩，仅用于可读性，不代表真实比例。 */
export function visualRadius(radius: number): number {
  if (!Number.isFinite(radius) || radius <= 0) return 0.12
  const earthRadii = radius / EARTH_RADIUS
  return Math.min(3.6, Math.max(0.14, 0.5 * Math.pow(earthRadii, 0.45)))
}

/** 天体表面密度估计，用于创建时由半径反推质量或反向计算 */
export const DENSITY = {
  star: 1408,
  planet: 5514,
  moon: 3344,
  asteroid: 2500,
  comet: 600,
  blackhole: 0,
} as const

export function solarMassToKg(m: number) {
  return m * SOLAR_MASS
}
export function kgToSolarMass(kg: number) {
  return kg / SOLAR_MASS
}
export function earthMassToKg(m: number) {
  return m * EARTH_MASS
}
export function kgToEarthMass(kg: number) {
  return kg / EARTH_MASS
}

/** 史瓦西半径 m = 2GM/c² */
export function schwarzschildRadius(massKg: number): number {
  return (2 * G * massKg) / (C_LIGHT * C_LIGHT)
}

/** 最内稳定圆轨道 ISCO = 3 r_s（史瓦西度规） */
export function iscoRadius(massKg: number): number {
  return 3 * schwarzschildRadius(massKg)
}

/** 圆轨道速度 m/s */
export function circularVelocity(centralMassKg: number, r: number): number {
  return Math.sqrt((G * centralMassKg) / r)
}

/** 逃逸速度 m/s */
export function escapeVelocity(centralMassKg: number, r: number): number {
  return Math.sqrt((2 * G * centralMassKg) / r)
}
