import { AU, DAY, EARTH_MASS, EARTH_RADIUS, G, SOLAR_MASS, SOLAR_RADIUS, schwarzschildRadius } from '../physics/constants';
import type { CelestialBody, EngineConfig } from '../physics/types';
import { createBody } from './body';
import { vec } from '../physics/vector';

export const DEFAULT_CONFIG: EngineConfig = { integrator: 'verlet', dt: 3600, softening: 0, collisionModel: 'merge', collisionsEnabled: true };
/** Approximate NASA Planetary Fact Sheet values; circular, coplanar initial orbits. */
export const PRESETS = [
  { name: '太阳', type: 'star' as const, mass: SOLAR_MASS, radius: SOLAR_RADIUS, color: '#ffc56b' },
  { name: '地球', type: 'planet' as const, mass: EARTH_MASS, radius: EARTH_RADIUS, color: '#58a6c9' },
  { name: '月球', type: 'moon' as const, mass: 7.342e22, radius: 1.7374e6, color: '#b4b9c7' },
  { name: '火星', type: 'planet' as const, mass: 6.4169e23, radius: 3.3895e6, color: '#c77752' },
  { name: '木星', type: 'planet' as const, mass: 1.89813e27, radius: 6.9911e7, color: '#c7aa87' },
  { name: '土星', type: 'planet' as const, mass: 5.683e26, radius: 5.8232e7, color: '#d9c79b' },
];

function centerOfMass(bodies: CelestialBody[]): void {
  const mass = bodies.reduce((s, b) => s + b.mass, 0);
  const p = vec(), v = vec();
  for (const b of bodies) for (const key of ['x', 'y', 'z'] as const) {
    p[key] += b.mass * b.position[key] / mass; v[key] += b.mass * b.velocity[key] / mass;
  }
  for (const b of bodies) for (const key of ['x', 'y', 'z'] as const) { b.position[key] -= p[key]; b.velocity[key] -= v[key]; }
}

export function binarySystem(mode: 'circular' | 'elliptical' | 'escape' = 'circular', distance = AU, centralMass = SOLAR_MASS, orbitingMass = EARTH_MASS): CelestialBody[] {
  const star = createBody({ ...PRESETS[0], mass: centralMass });
  const planet = createBody({ ...PRESETS[1], mass: orbitingMass, position: vec(distance, 0, 0) });
  const circularSpeed = Math.sqrt(G * (centralMass + orbitingMass) / distance);
  const factor = mode === 'elliptical' ? 0.72 : mode === 'escape' ? 1.5 : 1;
  planet.velocity = vec(0, circularSpeed * factor, 0);
  const bodies = [star, planet]; centerOfMass(bodies); return bodies;
}

export function solarSystem(): CelestialBody[] {
  const bodies = [createBody({ ...PRESETS[0] })];
  const data = [
    [PRESETS[1], AU], [PRESETS[3], 1.523679 * AU],
    [PRESETS[4], 5.2044 * AU], [PRESETS[5], 9.5826 * AU],
  ] as const;
  for (const [index, [preset, radius]] of data.entries()) {
    const speed = Math.sqrt(G * (SOLAR_MASS + preset.mass) / radius);
    const theta = [0.25, 2.15, 3.9, 5.25][index];
    bodies.push(createBody({ ...preset,
      position: vec(radius * Math.cos(theta), radius * Math.sin(theta), 0),
      velocity: vec(-speed * Math.sin(theta), speed * Math.cos(theta), 0) }));
  }
  centerOfMass(bodies); return bodies;
}

export function lagrangeSystem(): CelestialBody[] {
  const side = AU, m = SOLAR_MASS * 0.1;
  const bodies = [0, 1, 2].map(i => {
    const theta = i * 2 * Math.PI / 3;
    return createBody({ name: `拉格朗日星 ${i + 1}`, type: 'star', mass: m, radius: SOLAR_RADIUS * 0.6,
      color: ['#76c9d8', '#aa98db', '#dbab80'][i], position: vec(side / Math.sqrt(3) * Math.cos(theta), side / Math.sqrt(3) * Math.sin(theta), 0) });
  });
  const omega = Math.sqrt(G * 3 * m / side ** 3);
  for (const b of bodies) b.velocity = vec(-omega * b.position.y, omega * b.position.x, 0);
  centerOfMass(bodies); return bodies;
}

/** Chenciner–Montgomery figure-eight dimensionless IC, scaled to AU and 0.1 M☉ each. */
export function figureEightSystem(): CelestialBody[] {
  const scale = AU, m = SOLAR_MASS * 0.1, speedScale = Math.sqrt(G * m / scale);
  const pos = [vec(-0.97000436, 0.24308753), vec(0.97000436, -0.24308753), vec(0, 0)];
  const v3 = vec(-0.93240737, -0.86473146);
  return pos.map((p, i) => createBody({
    name: `八字节星 ${i + 1}`, type: 'star', mass: m, radius: SOLAR_RADIUS * 0.6,
    color: ['#72d5d0', '#b79ae6', '#e7b879'][i],
    position: vec(p.x * scale, p.y * scale, 0),
    velocity: i < 2 ? vec(-v3.x / 2 * speedScale, -v3.y / 2 * speedScale) : vec(v3.x * speedScale, v3.y * speedScale),
  }));
}

export function collisionSystem(): CelestialBody[] {
  const distance = 2e7, speed = 10_000, mass = 7.342e22;
  return [
    createBody({ name: '碰撞体 A', type: 'asteroid', mass, radius: 2e6, color: '#b3a195', position: vec(-distance, 0, 0), velocity: vec(speed, 0, 0) }),
    createBody({ name: '碰撞体 B', type: 'asteroid', mass, radius: 2e6, color: '#779dab', position: vec(distance, 0, 0), velocity: vec(-speed, 0, 0) }),
  ];
}

export function blackHoleSystem(): CelestialBody[] {
  const hole = createBody({ name: '中心黑洞', type: 'blackHole', mass: 10 * SOLAR_MASS, radius: schwarzschildRadius(10 * SOLAR_MASS), color: '#0a0d18', isStatic: false });
  const bodies = [hole];
  for (let i = 0; i < 3; i++) {
    const r = (1_000 + i * 400) * hole.radius;
    const a = i * Math.PI * 2 / 3;
    bodies.push(createBody({ name: `吸积伴星 ${i + 1}`, type: 'star', mass: 0.5 * SOLAR_MASS, radius: SOLAR_RADIUS * 0.5,
      color: ['#70cbd4', '#a593d0', '#d8a871'][i], position: vec(r * Math.cos(a), r * Math.sin(a), 0),
      velocity: vec(-Math.sqrt(G * hole.mass / r) * Math.sin(a), Math.sqrt(G * hole.mass / r) * Math.cos(a), 0) }));
  }
  centerOfMass(bodies); return bodies;
}

export const RECOMMENDED_DT = { solar: 6 * 3600, binary: 3600, three: 300, collision: 10, blackHole: 0.1 };
export const TIME_UNITS = [{ label: '秒', value: 1 }, { label: '分钟', value: 60 }, { label: '小时', value: 3600 }, { label: '天', value: DAY }];
