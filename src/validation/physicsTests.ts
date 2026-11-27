/**
 * 物理正确性自检（与 UI「自检」面板共用同一套实现，也可由 vitest 直接运行）
 * 测试 A–G 对应开发文档 10.1 节。
 */
import type { Body } from '../types'
import { G, AU, SOLAR_MASS, EARTH_MASS, circularVelocity, escapeVelocity } from '../physics/constants'
import { createBody } from '../physics/body'
import { pairForce } from '../physics/gravity'
import { stepVelocityVerlet, stepSemiImplicitEuler } from '../physics/integrators'
import { resolveCollisions } from '../physics/collisions'
import { computeConservation } from '../physics/conservation'

export interface TestResult {
  id: string
  name: string
  passed: boolean
  detail: string
  metric?: string
}

function fmt(x: number, digits = 3) {
  if (!Number.isFinite(x)) return 'NaN'
  if (x === 0) return '0'
  const exp = Math.floor(Math.log10(Math.abs(x)))
  if (exp < -3 || exp > 5) return `${x.toExponential(digits)}`
  return x.toFixed(digits)
}

function sunEarth(): Body[] {
  const sun = createBody({
    name: '太阳',
    type: 'star',
    mass: SOLAR_MASS,
    radius: 6.957e8,
    isStatic: false,
  })
  const r = AU
  const v = circularVelocity(SOLAR_MASS, r)
  const earth = createBody({
    name: '地球',
    type: 'planet',
    mass: EARTH_MASS,
    radius: 6.371e6,
    position: { x: r, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: v },
  })
  return [sun, earth]
}

export function runPhysicsTests(): TestResult[] {
  const results: TestResult[] = []

  // ---------- A. 两体引力大小 ----------
  {
    const a = createBody({ name: 'A', type: 'star', mass: 2e30, radius: 7e8, position: { x: 0, y: 0, z: 0 } })
    const b = createBody({ name: 'B', type: 'star', mass: 1e30, radius: 7e8, position: { x: AU, y: 0, z: 0 } })
    const f = pairForce(a, b, G, 0)
    const mag = Math.hypot(f.fx, f.fy, f.fz)
    const expect = (G * a.mass * b.mass) / AU ** 2
    const rel = Math.abs(mag - expect) / expect
    results.push({
      id: 'A',
      name: '两体引力大小',
      passed: rel < 1e-12,
      metric: `${fmt(mag)} N`,
      detail: `F = Gm₁m₂/r²，期望 ${fmt(expect)} N，相对误差 ${fmt(rel, 2)}`,
    })
  }

  // ---------- B. 牛顿第三定律 ----------
  {
    const a = createBody({ name: 'A', type: 'star', mass: 2e30, radius: 7e8, position: { x: 0, y: 0, z: 0 } })
    const b = createBody({ name: 'B', type: 'star', mass: 1e30, radius: 7e8, position: { x: 1.2e11, y: 3e10, z: -4e10 } })
    const f = pairForce(a, b, G, 0)
    const sumX = f.fx + f.gbx
    const sumY = f.fy + f.gby
    const sumZ = f.fz + f.gbz
    const magA = Math.hypot(f.fx, f.fy, f.fz)
    const magB = Math.hypot(f.gbx, f.gby, f.gbz)
    const rel = Math.abs(magA - magB) / magA
    const passed = rel < 1e-12 && Math.hypot(sumX, sumY, sumZ) / magA < 1e-12
    results.push({
      id: 'B',
      name: '牛顿第三定律',
      passed,
      metric: `|F₁₂| = |F₂₁| = ${fmt(magA)} N`,
      detail: `作用力与反作用力大小相等、方向相反，合力 ${fmt(Math.hypot(sumX, sumY, sumZ), 2)} N`,
    })
  }

  // ---------- C. 能量守恒 ----------
  {
    const bodies = sunEarth()
    const e0 = computeConservation(bodies, G, 0).E
    for (let i = 0; i < 5000; i++) stepVelocityVerlet(bodies, 3600, G, 0)
    const e1 = computeConservation(bodies, G, 0).E
    const rel = Math.abs(e1 - e0) / Math.abs(e0)
    results.push({
      id: 'C',
      name: '能量守恒（Velocity Verlet）',
      passed: rel < 1e-6,
      metric: `ΔE/E = ${fmt(rel, 2)}`,
      detail: `日地系统 5000 步（Δt = 3600 s），E₀ = ${fmt(e0)} J，E = ${fmt(e1)} J`,
    })
  }

  // ---------- C2. 积分器对照 ----------
  {
    const a = sunEarth()
    const b = sunEarth()
    const e0 = computeConservation(a, G, 0).E
    for (let i = 0; i < 5000; i++) stepSemiImplicitEuler(a, 3600, G, 0)
    for (let i = 0; i < 5000; i++) stepVelocityVerlet(b, 3600, G, 0)
    const errE = Math.abs(computeConservation(a, G, 0).E - e0) / Math.abs(e0)
    const errV = Math.abs(computeConservation(b, G, 0).E - e0) / Math.abs(e0)
    results.push({
      id: 'C2',
      name: '积分器精度对照',
      passed: errV <= errE * 1.5,
      metric: `Verlet ${fmt(errV, 2)} / Euler ${fmt(errE, 2)}`,
      detail: 'Velocity Verlet 的能量漂移应不劣于 Semi-implicit Euler',
    })
  }

  // ---------- D. 动量守恒 ----------
  {
    const bodies = sunEarth()
    const p0 = computeConservation(bodies, G, 0).P
    for (let i = 0; i < 5000; i++) stepVelocityVerlet(bodies, 3600, G, 0)
    const p1 = computeConservation(bodies, G, 0).P
    const mag0 = Math.hypot(p0.x, p0.y, p0.z)
    const rel = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z) / Math.max(mag0, 1e-30)
    results.push({
      id: 'D',
      name: '动量守恒',
      passed: rel < 1e-9,
      metric: `ΔP/P = ${fmt(rel, 2)}`,
      detail: `|P| = ${fmt(mag0)} kg·m/s`,
    })
  }

  // ---------- D2. 角动量守恒 ----------
  {
    const bodies = sunEarth()
    const l0 = computeConservation(bodies, G, 0).L
    for (let i = 0; i < 5000; i++) stepVelocityVerlet(bodies, 3600, G, 0)
    const l1 = computeConservation(bodies, G, 0).L
    const mag0 = Math.hypot(l0.x, l0.y, l0.z)
    const rel = Math.hypot(l1.x - l0.x, l1.y - l0.y, l1.z - l0.z) / mag0
    results.push({
      id: 'D2',
      name: '角动量守恒',
      passed: rel < 1e-9,
      metric: `ΔL/L = ${fmt(rel, 2)}`,
      detail: `|L| = ${fmt(mag0)} kg·m²/s`,
    })
  }

  // ---------- E. 圆轨道 ----------
  {
    const bodies = sunEarth()
    const r0 = Math.hypot(bodies[1].position.x, bodies[1].position.y, bodies[1].position.z)
    const T = 2 * Math.PI * Math.sqrt(r0 ** 3 / (G * SOLAR_MASS))
    const steps = Math.round(T / 3600)
    let maxDev = 0
    for (let i = 0; i < steps; i++) {
      stepVelocityVerlet(bodies, 3600, G, 0)
      const b = bodies[1]
      const r = Math.hypot(b.position.x, b.position.y, b.position.z)
      maxDev = Math.max(maxDev, Math.abs(r - r0) / r0)
    }
    const b = bodies[1]
    const close = Math.hypot(b.position.x - r0, b.position.y, b.position.z) / r0
    results.push({
      id: 'E',
      name: '圆轨道闭合性',
      passed: maxDev < 0.01 && close < 0.01,
      metric: `最大半径偏差 ${fmt(maxDev, 2)}，闭合偏差 ${fmt(close, 2)}`,
      detail: `周期 ${fmt(T / 86400, 1)} 天，积分 ${steps} 步`,
    })
  }

  // ---------- F. 逃逸轨道 ----------
  {
    const bodies = sunEarth()
    const r = AU
    const vEsc = escapeVelocity(SOLAR_MASS, r)
    bodies[1].velocity.z = vEsc * 1.2
    const e = computeConservation(bodies, G, 0).E
    let maxR = r
    for (let i = 0; i < 20000; i++) {
      stepVelocityVerlet(bodies, 3600, G, 0)
      const b = bodies[1]
      maxR = Math.max(maxR, Math.hypot(b.position.x, b.position.y, b.position.z))
    }
    results.push({
      id: 'F',
      name: '逃逸轨道',
      passed: e > 0 && maxR > r * 1.5,
      metric: `E = ${fmt(e)} J，r_max = ${fmt(maxR / AU, 2)} AU`,
      detail: `初速 1.2 × v_esc（v_esc = ${fmt(vEsc / 1000, 1)} km/s），总机械能为正且距离持续增大`,
    })
  }

  // ---------- G. 碰撞（完全非弹性合并） ----------
  {
    const a = createBody({
      name: 'A',
      type: 'planet',
      mass: 2e24,
      radius: 1e7,
      position: { x: -5e6, y: 0, z: 0 },
      velocity: { x: 1000, y: 0, z: 0 },
    })
    const b = createBody({
      name: 'B',
      type: 'planet',
      mass: 4e24,
      radius: 1e7,
      position: { x: 5e6, y: 0, z: 0 },
      velocity: { x: -300, y: 0, z: 0 },
    })
    const bodies = [a, b]
    const m0 = a.mass + b.mass
    const p0 = { x: a.mass * 1000 + b.mass * -300, y: 0, z: 0 }
    const events = resolveCollisions(bodies, { mode: 'merge' }, 0)
    const merged = bodies[0]
    const p1 = { x: merged.mass * merged.velocity.x, y: 0, z: 0 }
    const massOk = Math.abs(merged.mass - m0) / m0 < 1e-12
    const pOk = Math.abs(p1.x - p0.x) / Math.abs(p0.x) < 1e-12
    const rOk = Math.abs(merged.radius - Math.cbrt(2 * 1e21)) / Math.cbrt(2 * 1e21) < 1e-9
    results.push({
      id: 'G',
      name: '完全非弹性碰撞',
      passed: massOk && pOk && rOk && bodies.length === 1 && events.length === 1,
      metric: `m = ${fmt(merged.mass)} kg，|P| = ${fmt(Math.hypot(p1.x, p1.y, p1.z))} kg·m/s`,
      detail: `质量守恒、动量守恒、体积守恒半径 ${fmt(merged.radius / 1000, 1)} km`,
    })
  }

  // ---------- G2. 弹性碰撞 ----------
  {
    const a = createBody({
      name: 'A',
      type: 'planet',
      mass: 1e24,
      radius: 1e7,
      position: { x: -5e6, y: 0, z: 0 },
      velocity: { x: 2000, y: 0, z: 0 },
    })
    const b = createBody({
      name: 'B',
      type: 'planet',
      mass: 1e24,
      radius: 1e7,
      position: { x: 5e6, y: 0, z: 0 },
      velocity: { x: -1000, y: 0, z: 0 },
    })
    const bodies = [a, b]
    const p0 = { x: a.mass * 2000 + b.mass * -1000, y: 0, z: 0 }
    const ke0 = 0.5 * a.mass * 2000 ** 2 + 0.5 * b.mass * 1000 ** 2
    resolveCollisions(bodies, { mode: 'elastic' }, 0)
    const p1 = { x: a.mass * a.velocity.x + b.mass * b.velocity.x, y: 0, z: 0 }
    const ke1 =
      0.5 * a.mass * (a.velocity.x ** 2 + a.velocity.y ** 2 + a.velocity.z ** 2) +
      0.5 * b.mass * (b.velocity.x ** 2 + b.velocity.y ** 2 + b.velocity.z ** 2)
    results.push({
      id: 'G2',
      name: '弹性碰撞',
      passed:
        Math.abs(p1.x - p0.x) < 1e-6 * Math.abs(p0.x) + 1e-3 &&
        Math.abs(ke1 - ke0) / ke0 < 1e-9,
      metric: `ΔP/P = ${fmt(Math.abs(p1.x - p0.x) / Math.abs(p0.x), 2)}，ΔKE/KE = ${fmt(Math.abs(ke1 - ke0) / ke0, 2)}`,
      detail: `等质量对心碰撞后速度交换：v_A = ${fmt(a.velocity.x)} m/s，v_B = ${fmt(b.velocity.x)} m/s`,
    })
  }

  return results
}

export const allTestsPassed = (results: TestResult[]) => results.every((r) => r.passed)
