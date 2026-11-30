/**
 * 物理正确性自检（与 UI「自检」面板共用同一套实现，也可由 vitest 直接运行）
 * A–G 为 v1 核心用例，H–N 为 v2 新增：非弹性碰撞、恢复系数、固定天体、
 * 自适应步长、Barnes–Hut 精度、RK4 精度、能量分解一致性。
 */
import type { Body, EngineParams } from '../types'
import { G, AU, SOLAR_MASS, EARTH_MASS, circularVelocity, escapeVelocity } from '../physics/constants'
import { createBody } from '../physics/body'
import { pairForce, computeAccelerationsDirect } from '../physics/gravity'
import { computeAccelerationsBarnesHut } from '../physics/barnesHut'
import { stepVelocityVerlet, stepSemiImplicitEuler, stepRK4 } from '../physics/integrators'
import { resolveCollisions } from '../physics/collisions'
import { computeConservation, bodyEnergies } from '../physics/conservation'
import { SimulationController } from '../physics/engine'
import { DEFAULT_PARAMS } from '../store/controller'
import { mulberry32 } from '../utils/math'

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
      name: '完全非弹性碰撞（合并）',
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
    resolveCollisions(bodies, { mode: 'elastic', restitution: 1 }, 0)
    const p1 = { x: a.mass * a.velocity.x + b.mass * b.velocity.x, y: 0, z: 0 }
    const ke1 =
      0.5 * a.mass * (a.velocity.x ** 2 + a.velocity.y ** 2 + a.velocity.z ** 2) +
      0.5 * b.mass * (b.velocity.x ** 2 + b.velocity.y ** 2 + b.velocity.z ** 2)
    results.push({
      id: 'G2',
      name: '弹性碰撞（e = 1）',
      passed:
        Math.abs(p1.x - p0.x) < 1e-6 * Math.abs(p0.x) + 1e-3 &&
        Math.abs(ke1 - ke0) / ke0 < 1e-9,
      metric: `ΔP/P = ${fmt(Math.abs(p1.x - p0.x) / Math.abs(p0.x), 2)}，ΔKE/KE = ${fmt(Math.abs(ke1 - ke0) / ke0, 2)}`,
      detail: `等质量对心碰撞后速度交换：v_A = ${fmt(a.velocity.x)} m/s，v_B = ${fmt(b.velocity.x)} m/s`,
    })
  }

  // ---------- H. 完全非弹性（保留两体） ----------
  {
    const a = createBody({
      name: 'A',
      type: 'planet',
      mass: 2e24,
      radius: 1e7,
      position: { x: -5e6, y: 0, z: 0 },
      velocity: { x: 800, y: 0, z: 0 },
    })
    const b = createBody({
      name: 'B',
      type: 'planet',
      mass: 6e24,
      radius: 1e7,
      position: { x: 5e6, y: 0, z: 0 },
      velocity: { x: -400, y: 0, z: 0 },
    })
    const bodies = [a, b]
    const p0 = a.mass * 800 + b.mass * -400
    resolveCollisions(bodies, { mode: 'inelastic' }, 0)
    const p1 = a.mass * a.velocity.x + b.mass * b.velocity.x
    const sameVel = Math.abs(a.velocity.x - b.velocity.x) < 1e-9
    const vcm = p0 / (a.mass + b.mass)
    const pOk = Math.abs(p1 - p0) / Math.abs(p0) < 1e-12
    const vOk = Math.abs(a.velocity.x - vcm) / Math.abs(vcm) < 1e-12
    results.push({
      id: 'H',
      name: '完全非弹性碰撞（保留两体）',
      passed: sameVel && pOk && vOk && bodies.length === 2,
      metric: `v_cm = ${fmt(vcm)} m/s`,
      detail: `两体速度取共同质心速度，动量守恒 ΔP/P = ${fmt(Math.abs(p1 - p0) / Math.abs(p0), 2)}`,
    })
  }

  // ---------- I. 恢复系数与动能损失 ----------
  {
    const make = () => [
      createBody({
        name: 'A',
        type: 'planet',
        mass: 1e24,
        radius: 1e7,
        position: { x: -5e6, y: 0, z: 0 },
        velocity: { x: 1000, y: 0, z: 0 },
      }),
      createBody({
        name: 'B',
        type: 'planet',
        mass: 1e24,
        radius: 1e7,
        position: { x: 5e6, y: 0, z: 0 },
        velocity: { x: -1000, y: 0, z: 0 },
      }),
    ]
    const bodies = make()
    const ke0 = 0.5 * 1e24 * 1000 ** 2 * 2
    resolveCollisions(bodies, { mode: 'elastic', restitution: 0.5 }, 0)
    const ke1 =
      0.5 * 1e24 * (bodies[0].velocity.x ** 2) + 0.5 * 1e24 * (bodies[1].velocity.x ** 2)
    const ratio = ke1 / ke0
    const expected = 0.5 ** 2 // 等质量对心：KE₁/KE₀ = e²
    const err = Math.abs(ratio - expected) / expected
    results.push({
      id: 'I',
      name: '恢复系数与动能损失',
      passed: err < 1e-9,
      metric: `KE₁/KE₀ = ${fmt(ratio, 4)}（理论 e² = ${fmt(expected, 4)}）`,
      detail: `等质量对心碰撞 e = 0.5，动能保留比例应为 e²`,
    })
  }

  // ---------- J. 固定天体不被推动 ----------
  {
    const anchor = createBody({
      name: '锚点',
      type: 'star',
      mass: SOLAR_MASS,
      radius: 6.957e8,
      isStatic: true,
    })
    const impactor = createBody({
      name: '撞击体',
      type: 'planet',
      mass: 1e24,
      radius: 5e6,
      position: { x: 6.2e8, y: 0, z: 0 },
      velocity: { x: -20000, y: 0, z: 0 },
    })
    const bodies = [anchor, impactor]
    const p0 = impactor.mass * -20000
    resolveCollisions(bodies, { mode: 'elastic', restitution: 1 }, 0)
    const p1 = impactor.mass * impactor.velocity.x
    const anchorStill = anchor.velocity.x === 0 && anchor.velocity.y === 0 && anchor.velocity.z === 0
    const bounced = impactor.velocity.x > 0
    results.push({
      id: 'J',
      name: '固定天体碰撞边界',
      passed: anchorStill && bounced && Math.abs(p1 + p0) / Math.abs(p0) < 1e-12,
      metric: `v_impactor = ${fmt(impactor.velocity.x / 1000, 1)} km/s`,
      detail: '固定天体按无穷大质量处理：不被推动，碰撞体按恢复系数反弹',
    })
  }

  // ---------- K. 自适应步长 ----------
  {
    const build = () => sunEarth()
    const base: EngineParams = {
      ...DEFAULT_PARAMS,
      dt: 86400 * 10,
      collisionMode: 'none',
      adaptive: false,
      softening: 0,
    }
    const runUntil = (params: EngineParams, target: number) => {
      const bodies = build()
      const engine = new SimulationController(params)
      engine.reset(bodies)
      const e0 = computeConservation(bodies, G, params.softening).E
      let guard = 0
      while (engine.time < target && guard++ < 200) {
        engine.advance(bodies, 1, 10)
      }
      const e1 = computeConservation(bodies, G, params.softening).E
      return { error: Math.abs(e1 - e0) / Math.abs(e0), engine, time: engine.time }
    }
    const fixed = runUntil({ ...base, adaptive: false }, 86400 * 200)
    const adaptive = runUntil({ ...base, adaptive: true, adaptiveEta: 0.02 }, 86400 * 200)
    results.push({
      id: 'K',
      name: '自适应步长（粗步长圆轨道）',
      passed: adaptive.engine.effectiveDt < base.dt && adaptive.error < fixed.error,
      metric: `Δt_eff = ${fmt(adaptive.engine.effectiveDt, 0)} s，ΔE/E 固定 ${fmt(fixed.error, 2)} / 自适应 ${fmt(adaptive.error, 2)}`,
      detail: '设定 Δt = 10 天时自适应步长应自动缩小到动力学时间尺度，能量漂移显著小于固定步长',
    })
  }

  // ---------- L. Barnes–Hut 精度 ----------
  {
    const rand = mulberry32(4242)
    const bodies: Body[] = []
    for (let i = 0; i < 200; i++) {
      bodies.push(
        createBody({
          name: `P${i}`,
          type: i === 0 ? 'star' : 'planet',
          mass: i === 0 ? SOLAR_MASS : 1e23 + rand() * 1e24,
          radius: 1e7,
          position: {
            x: (rand() - 0.5) * 4 * AU,
            y: (rand() - 0.5) * 0.6 * AU,
            z: (rand() - 0.5) * 4 * AU,
          },
        }),
      )
    }
    const direct = bodies.map((b) => ({ x: 0, y: 0, z: 0 }))
    computeAccelerationsDirect(bodies, G, 1e8)
    for (let i = 0; i < bodies.length; i++) direct[i] = { ...bodies[i].acceleration }
    computeAccelerationsBarnesHut(bodies, G, 1e8, 0.5)
    let maxRel = 0
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i].acceleration
      const d = direct[i]
      const err = Math.hypot(a.x - d.x, a.y - d.y, a.z - d.z)
      const scale = Math.max(Math.hypot(d.x, d.y, d.z), 1e-12)
      maxRel = Math.max(maxRel, err / scale)
    }
    results.push({
      id: 'L',
      name: 'Barnes–Hut 近似精度',
      passed: maxRel < 0.02,
      metric: `逐体最大相对误差 ${(maxRel * 100).toFixed(3)}%（θ = 0.5，200 体）`,
      detail: '以直接求和为基准，八叉树单极近似在 θ = 0.5 时的加速度逐体相对误差应小于 2%',
    })
  }

  // ---------- M. RK4 单步精度 ----------
  {
    const dt = 86400 * 10
    const r = AU
    const omega = Math.sqrt((G * SOLAR_MASS) / r ** 3)
    const theta = omega * dt
    const exact = { x: r * Math.cos(theta), z: r * Math.sin(theta) }
    const runOne = (fn: typeof stepVelocityVerlet) => {
      const bodies = sunEarth()
      fn(bodies, dt, G, 0)
      const b = bodies[1]
      return Math.hypot(b.position.x - exact.x, b.position.z - exact.z) / r
    }
    const errRK4 = runOne(stepRK4)
    const errVerlet = runOne(stepVelocityVerlet)
    results.push({
      id: 'M',
      name: 'RK4 单步精度',
      passed: errRK4 < errVerlet / 10,
      metric: `RK4 ${fmt(errRK4, 2)} / Verlet ${fmt(errVerlet, 2)}`,
      detail: `以 10 天为单步、与解析圆轨道对比：四阶方法应显著优于二阶 Verlet`,
    })
  }

  // ---------- N. 能量分解一致性 ----------
  {
    const bodies = sunEarth()
    const total = computeConservation(bodies, G, 1e8)
    let kSum = 0
    for (const b of bodies) kSum += bodyEnergies(b, bodies, G, 1e8).kinetic
    const rel = Math.abs(kSum - total.K) / Math.max(Math.abs(total.K), 1e-30)
    results.push({
      id: 'N',
      name: '能量分解一致性',
      passed: rel < 1e-12,
      metric: `ΣK_body / K_system = ${fmt(1 - rel, 6)}`,
      detail: '检查器逐体动能之和应等于系统动能（同一套质量/速度定义）',
    })
  }

  return results
}

export const allTestsPassed = (results: TestResult[]) => results.every((r) => r.passed)
