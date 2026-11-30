import {
  AU,
  G,
  SOLAR_MASS,
  circularVelocity,
  schwarzschildRadius,
} from './constants'
import { createBody } from './body'
import { CELESTIAL_PRESETS, circularOrbit } from '../celestial/presets'
import type { Body, EngineParams, Mode, Vec3 } from '../types'
import { mulberry32 } from '../utils/math'

export interface SystemPreset {
  key: string
  name: string
  description: string
  mode: Mode
  bodies: Body[]
  speed: number
  dt: number
  /** 载入时覆盖的引擎参数（积分器/碰撞模型/自适应/BH 等） */
  params?: Partial<EngineParams>
  /** 载入后建议的相机距离（场景单位） */
  viewDistance?: number
  tags?: string[]
}

const DEG = Math.PI / 180

/** 太阳系（真实天文数据 + 圆轨道近似），含主小行星带 */
export function solarSystem(opts: { asteroids?: number; outer?: boolean } = {}): Body[] {
  const sun = createBody({
    name: '太阳',
    type: 'star',
    mass: SOLAR_MASS,
    radius: 6.957e8,
    color: '#ffcf6b',
    luminosity: 1,
    isStatic: false,
  })
  const bodies: Body[] = [sun]
  const planets = CELESTIAL_PRESETS.filter((p) => p.type === 'planet')
  const angles = [0.6, 2.1, 4.2, 1.1, 3.4, 5.3, 2.7, 0.2]
  planets.forEach((p, i) => {
    if (opts.outer === false && (p.key === 'uranus' || p.key === 'neptune')) return
    const a = p.semiMajorAxis! * AU
    const orbit = circularOrbit(sun, a, angles[i % angles.length], p.inclination ?? 0)
    bodies.push(
      createBody({
        name: p.name,
        type: 'planet',
        mass: p.mass,
        radius: p.radius,
        color: p.color,
        position: orbit.position,
        velocity: orbit.velocity,
      }),
    )
  })

  if (opts.asteroids !== 0) {
    const rand = mulberry32(20241127)
    const count = opts.asteroids ?? 64
    for (let i = 0; i < count; i++) {
      const a = (2.1 + rand() * 1.2) * AU
      const angle = rand() * Math.PI * 2
      const inc = (rand() - 0.5) * 12
      const mass = 10 ** (17 + rand() * 3)
      const orbit = circularOrbit(sun, a, angle, inc)
      bodies.push(
        createBody({
          name: `小行星 ${i + 1}`,
          type: 'asteroid',
          mass,
          color: i % 5 === 0 ? '#c9a27a' : '#9aa4b8',
          position: orbit.position,
          velocity: orbit.velocity,
          collisionEnabled: false,
          seed: Math.floor(rand() * 1e6),
        }),
      )
    }
  }
  return bodies
}

/** 双星系统：质量 m1、m2，间距 d，圆轨道 */
export function binarySystem(
  m1Solar = 1,
  m2Solar = 1,
  separationAU = 0.5,
  velocityScale = 1,
): Body[] {
  const m1 = m1Solar * SOLAR_MASS
  const m2 = m2Solar * SOLAR_MASS
  const d = separationAU * AU
  const M = m1 + m2
  // 每个天体绕质心的圆轨道速度：v_i = sqrt(G m_j² / (d M))
  const v1 = Math.sqrt((G * m2 * m2) / (d * M)) * velocityScale
  const v2 = Math.sqrt((G * m1 * m1) / (d * M)) * velocityScale
  const r1 = (d * m2) / M
  const r2 = (d * m1) / M
  return [
    createBody({
      name: '恒星 A',
      type: 'star',
      mass: m1,
      color: m1Solar >= 1 ? '#ffb35c' : '#9fc4ff',
      luminosity: m1Solar,
      position: { x: -r1, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: -v1 },
    }),
    createBody({
      name: '恒星 B',
      type: 'star',
      mass: m2,
      color: '#7fb2ff',
      luminosity: m2Solar,
      position: { x: r2, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: v2 },
    }),
  ]
}

/** 三角（拉格朗日）三体解：等质量、等边三角形、绕质心旋转 */
export function lagrangeTriangle(massSolar = 1, sideAU = 1): Body[] {
  const m = massSolar * SOLAR_MASS
  const a = sideAU * AU
  const R = a / Math.sqrt(3)
  const omega = Math.sqrt((G * 3 * m) / a ** 3)
  const v = omega * R
  const bodies: Body[] = []
  for (let i = 0; i < 3; i++) {
    const ang = (i * 2 * Math.PI) / 3 + Math.PI / 2
    bodies.push(
      createBody({
        name: `天体 ${String.fromCharCode(65 + i)}`,
        type: 'star',
        mass: m,
        color: ['#ffcf6b', '#7fb2ff', '#ff8fa3'][i],
        luminosity: massSolar,
        position: { x: R * Math.cos(ang), y: 0, z: R * Math.sin(ang) },
        velocity: { x: -v * Math.sin(ang), y: 0, z: v * Math.cos(ang) },
      }),
    )
  }
  return bodies
}

/**
 * 三体"8 字形"周期解（Chenciner & Montgomery, 2000）。
 * 初始条件取自标准数值解，单位换算：长度 1 AU、质量 1 M☉、时间单位 T = sqrt(L³/GM)。
 * 这是真实数值初始条件，不是视觉动画。
 */
export function figureEight(): Body[] {
  const T0 = Math.sqrt(AU ** 3 / (G * SOLAR_MASS)) // 时间单位 ≈ 5.02e6 s
  const V0 = AU / T0 // 速度单位 ≈ 2.98e4 m/s
  const x = 0.97000436
  const y = -0.24308753
  const vx3 = -0.93240737
  const vy3 = -0.86473146
  const mk = (name: string, px: number, py: number, vx: number, vy: number, color: string) =>
    createBody({
      name,
      type: 'star',
      mass: SOLAR_MASS,
      color,
      luminosity: 1,
      position: { x: px * AU, y: 0, z: py * AU },
      velocity: { x: vx * V0, y: 0, z: vy * V0 },
    })
  return [
    mk('天体 A', x, y, -vx3 / 2, -vy3 / 2, '#ffcf6b'),
    mk('天体 B', -x, -y, -vx3 / 2, -vy3 / 2, '#7fb2ff'),
    mk('天体 C', 0, 0, vx3, vy3, '#ff8fa3'),
  ]
}

/** 一般三体（非周期、混沌） */
export function chaoticThreeBody(): Body[] {
  const rand = mulberry32(777)
  const masses = [1.0, 0.6, 0.35]
  const colors = ['#ffcf6b', '#7fb2ff', '#ff8fa3']
  const bodies: Body[] = []
  for (let i = 0; i < 3; i++) {
    const r = (0.7 + rand() * 0.5) * AU
    const ang = rand() * Math.PI * 2
    const v = (6 + rand() * 8) * 1000
    bodies.push(
      createBody({
        name: `天体 ${String.fromCharCode(65 + i)}`,
        type: 'star',
        mass: masses[i] * SOLAR_MASS,
        color: colors[i],
        luminosity: masses[i],
        position: { x: r * Math.cos(ang), y: (rand() - 0.5) * 0.3 * AU, z: r * Math.sin(ang) },
        velocity: {
          x: -Math.sin(ang) * v,
          y: (rand() - 0.5) * 3000,
          z: Math.cos(ang) * v,
        },
      }),
    )
  }
  return bodies
}

/** 碰撞实验：中心恒星 + 两颗行星（其中一颗为撞击轨道） */
export function collisionScenario(): Body[] {
  const sun = createBody({
    name: '中心恒星',
    type: 'star',
    mass: SOLAR_MASS,
    radius: 6.957e8,
    color: '#ffcf6b',
    luminosity: 1,
    isStatic: false,
  })
  const r = 0.6 * AU
  const vCirc = circularVelocity(sun.mass, r)
  const planetA = createBody({
    name: '撞击体 α',
    type: 'planet',
    mass: 5.97237e24,
    radius: 6.371e6,
    color: '#e0663b',
    position: { x: r, y: 0, z: 0 },
    // 径向速度分量使其落入内轨，最终与另一颗行星相撞
    velocity: { x: 0, y: 0, z: vCirc * 0.9 },
  })
  const planetB = createBody({
    name: '目标行星 β',
    type: 'planet',
    mass: 5.97237e24 * 1.5,
    radius: 7.2e6,
    color: '#4a9be8',
    position: { x: -r * 0.75, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: -circularVelocity(sun.mass, r * 0.75) },
  })
  return [sun, planetA, planetB]
}

/** 黑洞 + 测试粒子（牛顿近似，仅用于第一版黑洞实验室） */
export function blackHoleSystem(massSolar = 2e6): Body[] {
  const bh = createBody({
    name: 'SGR A* 模型',
    type: 'blackhole',
    mass: massSolar * SOLAR_MASS,
    radius: schwarzschildRadius(massSolar * SOLAR_MASS),
    color: '#000000',
    luminosity: 0,
    isStatic: true,
  })
  const rs = schwarzschildRadius(bh.mass)
  const bodies: Body[] = [bh]
  const rand = mulberry32(99)
  const radii = [6, 10, 16]
  for (let i = 0; i < radii.length; i++) {
    const r = radii[i] * rs
    const ang = rand() * Math.PI * 2
    const v = circularVelocity(bh.mass, r)
    bodies.push(
      createBody({
        name: `测试粒子 ${i + 1}`,
        type: 'planet',
        mass: 1e24,
        radius: 1e6,
        color: ['#7fe3c8', '#b58cff', '#f2f4ff'][i],
        position: { x: r * Math.cos(ang), y: 0, z: r * Math.sin(ang) },
        velocity: { x: -v * Math.sin(ang), y: 0, z: v * Math.cos(ang) },
        collisionEnabled: false,
      }),
    )
  }
  return bodies
}

/** 大规模小行星带：用于演示 Barnes–Hut 八叉树（直接求和 O(N²) 会明显掉帧） */
export function asteroidBeltSystem(asteroidCount = 480): Body[] {
  const sun = createBody({
    name: '太阳',
    type: 'star',
    mass: SOLAR_MASS,
    radius: 6.957e8,
    color: '#ffcf6b',
    luminosity: 1,
  })
  const bodies: Body[] = [sun]
  const jupiter = CELESTIAL_PRESETS.find((p) => p.key === 'jupiter')!
  const jOrbit = circularOrbit(sun, jupiter.semiMajorAxis! * AU, 1.2)
  bodies.push(
    createBody({
      name: '木星',
      type: 'planet',
      mass: jupiter.mass,
      radius: jupiter.radius,
      color: jupiter.color,
      position: jOrbit.position,
      velocity: jOrbit.velocity,
    }),
  )
  const rand = mulberry32(20260101)
  for (let i = 0; i < asteroidCount; i++) {
    const a = (2.1 + rand() * 1.25) * AU
    const ang = rand() * Math.PI * 2
    const inc = (rand() - 0.5) * 16
    const orbit = circularOrbit(sun, a, ang, inc)
    bodies.push(
      createBody({
        name: `小行星 ${i + 1}`,
        type: 'asteroid',
        mass: 10 ** (15 + rand() * 4),
        position: orbit.position,
        velocity: orbit.velocity,
        collisionEnabled: false,
        color: rand() > 0.7 ? '#c9a27a' : '#9aa4b8',
        seed: Math.floor(rand() * 1e6),
      }),
    )
  }
  return bodies
}

/** 弹性碰撞：两颗行星以反向速度对心接近，可比较恢复系数 e 的效果 */
export function elasticCollisionScenario(restitution = 0.9): Body[] {
  const d = 0.05 * AU
  const v = 12_000
  const a = createBody({
    name: '红行星',
    type: 'planet',
    mass: 5.97237e24,
    radius: 6.371e6,
    color: '#e0663b',
    position: { x: -d / 2, y: 0, z: 0 },
    velocity: { x: v, y: 0, z: 0 },
    collisionEnabled: true,
  })
  const b = createBody({
    name: '蓝行星',
    type: 'planet',
    mass: 5.97237e24,
    radius: 6.371e6,
    color: '#4a9be8',
    position: { x: d / 2, y: 0, z: 0 },
    velocity: { x: -v, y: 0, z: 0 },
    collisionEnabled: true,
  })
  return [a, b]
}

export const SYSTEM_PRESETS: SystemPreset[] = [
  {
    key: 'solar',
    name: '太阳系',
    description: '太阳 + 8 大行星 + 主小行星带，圆轨道初始条件（真实质量/半径）',
    mode: 'universe',
    bodies: solarSystem({ asteroids: 64 }),
    speed: 20,
    dt: 3600,
    params: { collisionMode: 'merge', adaptive: false, gravityModel: 'direct' },
    viewDistance: 270,
    tags: ['N 体', '真实数据'],
  },
  {
    key: 'solar-inner',
    name: '内太阳系',
    description: '太阳 + 类地行星 + 木星，适合观察短周期轨道细节',
    mode: 'universe',
    bodies: solarSystem({ asteroids: 0 }),
    speed: 6,
    dt: 1800,
    params: { collisionMode: 'merge', adaptive: true, adaptiveEta: 0.01 },
    viewDistance: 190,
    tags: ['N 体'],
  },
  {
    key: 'binary-circular',
    name: '双星 · 圆轨道',
    description: '两颗 1 M☉ 恒星，间距 0.5 AU，圆轨道',
    mode: 'twoBody',
    bodies: binarySystem(1, 1, 0.5, 1),
    speed: 4,
    dt: 1800,
    params: { collisionMode: 'merge', adaptive: true, adaptiveEta: 0.03 },
    viewDistance: 62,
    tags: ['双体', '周期解'],
  },
  {
    key: 'binary-ellipse',
    name: '双星 · 椭圆轨道',
    description: '0.85× 圆轨道速度，形成椭圆束缚轨道',
    mode: 'twoBody',
    bodies: binarySystem(1, 1, 0.5, 0.85),
    speed: 4,
    dt: 1800,
    params: { collisionMode: 'merge', adaptive: true, adaptiveEta: 0.03 },
    viewDistance: 62,
    tags: ['双体', '束缚轨道'],
  },
  {
    key: 'binary-escape',
    name: '双星 · 逃逸轨道',
    description: '1.6× 圆轨道速度，双星相互逃逸（双曲线轨道）',
    mode: 'twoBody',
    bodies: binarySystem(1, 1, 0.5, 1.6),
    speed: 4,
    dt: 1800,
    params: { collisionMode: 'merge', adaptive: true, adaptiveEta: 0.03 },
    viewDistance: 90,
    tags: ['双体', '逃逸'],
  },
  {
    key: 'three-lagrange',
    name: '三体 · 拉格朗日三角',
    description: '等质量三体，等边三角形构型，严格周期解',
    mode: 'threeBody',
    bodies: lagrangeTriangle(1, 1),
    speed: 3,
    dt: 1800,
    params: { collisionMode: 'merge', adaptive: true, adaptiveEta: 0.03 },
    viewDistance: 120,
    tags: ['三体', '周期解'],
  },
  {
    key: 'three-figure8',
    name: '三体 · 8 字形解',
    description: 'Chenciner–Montgomery 周期解，真实数值初始条件',
    mode: 'threeBody',
    bodies: figureEight(),
    speed: 2,
    dt: 900,
    params: { collisionMode: 'merge', adaptive: true, adaptiveEta: 0.02, integrator: 'verlet' },
    viewDistance: 120,
    tags: ['三体', '周期解', '数值初始条件'],
  },
  {
    key: 'three-chaotic',
    name: '三体 · 混沌系统',
    description: '一般三体系统，轨道对初始条件极度敏感',
    mode: 'threeBody',
    bodies: chaoticThreeBody(),
    speed: 3,
    dt: 1800,
    params: { collisionMode: 'merge', adaptive: true, adaptiveEta: 0.02 },
    viewDistance: 140,
    tags: ['三体', '混沌'],
  },
  {
    key: 'collision',
    name: '碰撞 · 吸积实验',
    description: '中心恒星 + 两颗行星，观察完全非弹性合并',
    mode: 'collision',
    bodies: collisionScenario(),
    speed: 1.2,
    dt: 600,
    params: { collisionMode: 'merge', adaptive: true, adaptiveEta: 0.01, restitution: 0 },
    viewDistance: 130,
    tags: ['碰撞', '合并'],
  },
  {
    key: 'blackhole',
    name: '黑洞 · 测试粒子',
    description: '2×10⁶ M☉ 黑洞 + 3 个测试粒子（牛顿近似，Δt 已按最短轨道周期调小）',
    mode: 'blackhole',
    bodies: blackHoleSystem(2e6),
    speed: 0.03,
    dt: 12,
    params: { collisionMode: 'none', adaptive: true, adaptiveEta: 0.004, softening: 0 },
    viewDistance: 70,
    tags: ['黑洞', '近似'],
  },
  {
    key: 'asteroid-belt',
    name: '小行星带 · 480 体',
    description: '太阳 + 木星 + 480 颗小行星，启用 Barnes–Hut 八叉树（O(N log N)）实时运行',
    mode: 'universe',
    bodies: asteroidBeltSystem(480),
    speed: 30,
    dt: 7200,
    params: { gravityModel: 'barnesHut', theta: 0.5, collisionMode: 'none', adaptive: false },
    viewDistance: 330,
    tags: ['性能', 'Barnes–Hut', '大规模'],
  },
  {
    key: 'collision-elastic',
    name: '碰撞 · 弹性对照',
    description: '两颗等质量行星对心接近，恢复系数 e = 0.9，观察动能损失',
    mode: 'collision',
    bodies: elasticCollisionScenario(0.9),
    speed: 1,
    dt: 120,
    params: { collisionMode: 'elastic', restitution: 0.9, adaptive: true, adaptiveEta: 0.02 },
    viewDistance: 34,
    tags: ['碰撞', '弹性'],
  },
]

export const findPreset = (key: string) => SYSTEM_PRESETS.find((p) => p.key === key)

/** 在给定位置附近创建一颗圆轨道行星 */
export function orbitingPlanet(
  central: Body,
  radiusMeters: number,
  mass = 5.97237e24,
  color = '#4a9be8',
  angle = 0,
): Body {
  const orbit = circularOrbit(central, radiusMeters, angle)
  return createBody({
    name: '新行星',
    type: 'planet',
    mass,
    color,
    position: orbit.position,
    velocity: orbit.velocity,
  })
}

export type { Vec3 }
