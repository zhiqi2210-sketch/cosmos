import {
  AU,
  EARTH_MASS,
  EARTH_RADIUS,
  SOLAR_MASS,
  SOLAR_RADIUS,
  circularVelocity,
} from '../physics/constants'
import { createBody } from '../physics/body'
import type { Body, Vec3 } from '../types'

/**
 * 常用天体预设参数。
 * 数据来源：
 *  - NASA Planetary Fact Sheet (https://nssdc.gsfc.nasa.gov/planetary/factsheet/)
 *  - IAU 2015 Resolution B3（名义太阳质量参数、名义太阳半径）
 *  - 站点平近点角取 J2000 近似值，仅用于构造初始角度
 */
export interface CelestialPreset {
  key: string
  name: string
  nameEn: string
  type: Body['type']
  mass: number
  radius: number
  color: string
  /** 半长轴 AU（仅行星） */
  semiMajorAxis?: number
  /** 轨道周期 天 */
  period?: number
  /** 默认轨道倾角（度） */
  inclination?: number
  luminosity?: number
  note?: string
}

const DEG = Math.PI / 180

export const CELESTIAL_PRESETS: CelestialPreset[] = [
  {
    key: 'sun',
    name: '太阳',
    nameEn: 'Sun',
    type: 'star',
    mass: SOLAR_MASS,
    radius: SOLAR_RADIUS,
    color: '#ffcf6b',
    luminosity: 1,
    note: 'G2V 主序星，光度 1 L☉',
  },
  {
    key: 'mercury',
    name: '水星',
    nameEn: 'Mercury',
    type: 'planet',
    mass: 3.3011e23,
    radius: 2.4397e6,
    color: '#b9a58c',
    semiMajorAxis: 0.38709893,
    period: 87.969,
    inclination: 7.0,
  },
  {
    key: 'venus',
    name: '金星',
    nameEn: 'Venus',
    type: 'planet',
    mass: 4.8675e24,
    radius: 6.0518e6,
    color: '#e8c07a',
    semiMajorAxis: 0.72333199,
    period: 224.701,
    inclination: 3.39,
  },
  {
    key: 'earth',
    name: '地球',
    nameEn: 'Earth',
    type: 'planet',
    mass: EARTH_MASS,
    radius: EARTH_RADIUS,
    color: '#4a9be8',
    semiMajorAxis: 1.00000011,
    period: 365.256,
    inclination: 0.0,
  },
  {
    key: 'moon',
    name: '月球',
    nameEn: 'Moon',
    type: 'moon',
    mass: 7.342e22,
    radius: 1.7374e6,
    color: '#cfd3d8',
    note: '地球卫星，平均轨道半径 384,400 km',
  },
  {
    key: 'mars',
    name: '火星',
    nameEn: 'Mars',
    type: 'planet',
    mass: 6.4171e23,
    radius: 3.3895e6,
    color: '#d1663b',
    semiMajorAxis: 1.52366231,
    period: 686.98,
    inclination: 1.85,
  },
  {
    key: 'jupiter',
    name: '木星',
    nameEn: 'Jupiter',
    type: 'planet',
    mass: 1.8982e27,
    radius: 6.9911e7,
    color: '#d9a066',
    semiMajorAxis: 5.20336301,
    period: 4332.589,
    inclination: 1.3,
  },
  {
    key: 'saturn',
    name: '土星',
    nameEn: 'Saturn',
    type: 'planet',
    mass: 5.6834e26,
    radius: 5.8232e7,
    color: '#e3c98f',
    semiMajorAxis: 9.53707032,
    period: 10759.22,
    inclination: 2.49,
  },
  {
    key: 'uranus',
    name: '天王星',
    nameEn: 'Uranus',
    type: 'planet',
    mass: 8.681e25,
    radius: 2.5362e7,
    color: '#8fd3e0',
    semiMajorAxis: 19.19126393,
    period: 30685.4,
    inclination: 0.77,
  },
  {
    key: 'neptune',
    name: '海王星',
    nameEn: 'Neptune',
    type: 'planet',
    mass: 1.02413e26,
    radius: 2.4622e7,
    color: '#4b6fd6',
    semiMajorAxis: 30.06896348,
    period: 60189,
    inclination: 1.77,
  },
]

export const PRESET_MAP: Record<string, CelestialPreset> = Object.fromEntries(
  CELESTIAL_PRESETS.map((p) => [p.key, p]),
)

export function presetToBody(key: string, position?: Vec3, velocity?: Vec3): Body {
  const p = PRESET_MAP[key]
  if (!p) throw new Error(`未知预设: ${key}`)
  return createBody({
    name: p.name,
    type: p.type,
    mass: p.mass,
    radius: p.radius,
    color: p.color,
    luminosity: p.luminosity,
    position,
    velocity,
  })
}

/**
 * 在中心天体周围构造圆轨道（速度按 v = sqrt(GM/r) 计算）。
 * 轨道平面默认为黄道面（XZ 平面），可指定倾角。
 */
export function circularOrbit(
  central: Body,
  r: number,
  angleRad: number,
  inclinationDeg = 0,
): { position: Vec3; velocity: Vec3 } {
  const inc = inclinationDeg * DEG
  const cosA = Math.cos(angleRad)
  const sinA = Math.sin(angleRad)
  // 先在 XZ 平面内，再绕 X 轴倾斜
  const x = r * cosA
  const z = r * sinA
  const y = z * Math.sin(inc)
  const zTilted = z * Math.cos(inc)
  const v = circularVelocity(central.mass, r)
  // 逆时针（从 +Y 俯视）公转，使角动量指向 +Y，与真实太阳系方向一致
  const vx = v * sinA
  const vz = -v * cosA
  return {
    position: { x: x + central.position.x, y: y + central.position.y, z: zTilted + central.position.z },
    velocity: {
      x: central.velocity.x + vx,
      y: central.velocity.y + vz * Math.sin(inc),
      z: central.velocity.z + vz * Math.cos(inc),
    },
  }
}
