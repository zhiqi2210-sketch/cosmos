import type { Body, BodyType, Vec3 } from '../types'
import { DENSITY } from './constants'

let counter = 0

export const newId = () => `b_${Date.now().toString(36)}_${(counter++).toString(36)}`

export interface BodyInit {
  id?: string
  name?: string
  type?: BodyType
  mass?: number
  radius?: number
  position?: Vec3
  velocity?: Vec3
  color?: string
  isStatic?: boolean
  collisionEnabled?: boolean
  luminosity?: number
  seed?: number
}

export const TYPE_LABEL: Record<BodyType, string> = {
  star: '恒星',
  planet: '行星',
  moon: '卫星',
  asteroid: '小行星',
  comet: '彗星',
  blackhole: '黑洞',
}

/** 由质量与类型密度估算半径（m） */
export function radiusFromMass(mass: number, type: BodyType): number {
  const rho = DENSITY[type] || 3000
  return Math.cbrt((3 * mass) / (4 * Math.PI * rho))
}

/** 由半径与类型密度估算质量（kg） */
export function massFromRadius(radius: number, type: BodyType): number {
  const rho = DENSITY[type] || 3000
  return (4 / 3) * Math.PI * radius ** 3 * rho
}

export function createBody(init: BodyInit): Body {
  const type = init.type ?? 'planet'
  let mass = init.mass
  let radius = init.radius
  if (mass === undefined && radius === undefined) {
    mass = type === 'star' ? 1.98847e30 : 5.97237e24
  }
  if (mass === undefined && radius !== undefined) mass = massFromRadius(radius, type)
  if (radius === undefined && mass !== undefined) radius = radiusFromMass(mass, type)
  if (!mass || !Number.isFinite(mass) || mass <= 0) mass = 1
  if (!radius || !Number.isFinite(radius) || radius <= 0) radius = radiusFromMass(mass, type)

  return {
    id: init.id ?? newId(),
    name: init.name ?? '未命名天体',
    type,
    mass,
    radius,
    position: init.position ? { ...init.position } : { x: 0, y: 0, z: 0 },
    velocity: init.velocity ? { ...init.velocity } : { x: 0, y: 0, z: 0 },
    acceleration: { x: 0, y: 0, z: 0 },
    color: init.color ?? '#8fa8ff',
    density: mass / ((4 / 3) * Math.PI * radius ** 3),
    isStatic: init.isStatic ?? false,
    collisionEnabled: init.collisionEnabled ?? true,
    luminosity: init.luminosity ?? (type === 'star' ? 1 : 0),
    seed: init.seed ?? Math.floor(Math.random() * 1e6),
  }
}

export function cloneBody(b: Body): Body {
  return {
    ...b,
    position: { ...b.position },
    velocity: { ...b.velocity },
    acceleration: { ...b.acceleration },
  }
}

export function cloneBodies(bodies: Body[]): Body[] {
  return bodies.map(cloneBody)
}

export const BODY_COLORS = [
  '#4a9be8',
  '#e8b46b',
  '#d1663b',
  '#7fe3c8',
  '#b58cff',
  '#f2f4ff',
  '#ff8fa3',
  '#8fd3e0',
] as const
