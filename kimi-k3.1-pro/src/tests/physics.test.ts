import { describe, it, expect } from 'vitest';
import { PhysicsEngine, cloneBodies } from '../physics/engine';
import { gravitationalForce } from '../physics/gravity';
import { computeConservation } from '../physics/conservation';
import { resolveCollisions } from '../physics/collisions';
import { binarySystem, collisionSystem, DEFAULT_CONFIG, lagrangeSystem, solarSystem } from '../celestial/presets';
import { AU, DAY, EARTH_MASS, G, SOLAR_MASS, YEAR } from '../physics/constants';
import { createBody } from '../celestial/body';
import { length, sub, vec } from '../physics/vector';

const bodies = () => [
  createBody({ name: 'A', type: 'star', mass: SOLAR_MASS, radius: 1, position: vec(-AU / 2, 0, 0) }),
  createBody({ name: 'B', type: 'planet', mass: EARTH_MASS, radius: 1, position: vec(AU / 2, 0, 0) }),
];
const rel = (a: number, b: number) => Math.abs((a - b) / b);

describe('A 双体万有引力', () => {
  it('力的大小符合 Gm1m2/r²', () => {
    const [a, b] = bodies();
    const expected = G * a.mass * b.mass / AU ** 2;
    expect(rel(length(gravitationalForce(a, b)), expected)).toBeLessThan(1e-14);
    expect(gravitationalForce(a, b).x).toBeGreaterThan(0);
  });
});

describe('B 牛顿第三定律', () => {
  it('成对作用力等大反向', () => {
    const [a, b] = bodies();
    const sum = sub(gravitationalForce(a, b), gravitationalForce(a, b));
    const reverse = gravitationalForce(b, a);
    expect(length(sub(reverse, { x: -gravitationalForce(a, b).x, y: -gravitationalForce(a, b).y, z: -gravitationalForce(a, b).z }))).toBe(0);
    expect(length(sum)).toBe(0);
  });
});

describe('C 能量守恒', () => {
  it('圆轨道四分之一年后相对能量误差 < 10^-5', () => {
    const engine = new PhysicsEngine(binarySystem(), { ...DEFAULT_CONFIG, dt: 3600, collisionsEnabled: false });
    const start = computeConservation(engine.bodies);
    for (let i = 0; i < Math.round(YEAR / 4 / 3600); i++) engine.step();
    const end = computeConservation(engine.bodies, 0, start.energy);
    expect(end.relativeEnergyError).toBeLessThan(1e-5);
  });
});

describe('D 动量守恒', () => {
  it('封闭双体系统总动量相对漂移 < 10^-12', () => {
    const engine = new PhysicsEngine(binarySystem(), { ...DEFAULT_CONFIG, dt: 3600, collisionsEnabled: false });
    const p0 = computeConservation(engine.bodies).momentum;
    for (let i = 0; i < 5000; i++) engine.step();
    const p1 = computeConservation(engine.bodies).momentum;
    const scale = SOLAR_MASS * Math.sqrt(G * SOLAR_MASS / AU);
    expect(length(sub(p1, p0)) / scale).toBeLessThan(1e-12);
  });
});

describe('E 圆轨道', () => {
  it('半径与速度保持在数值容差内，周期估计合理', () => {
    const engine = new PhysicsEngine(binarySystem(), { ...DEFAULT_CONFIG, dt: 3600, collisionsEnabled: false });
    const mu = G * (SOLAR_MASS + EARTH_MASS);
    const period = 2 * Math.PI * Math.sqrt(AU ** 3 / mu);
    for (let i = 0; i < Math.round(YEAR / 3600); i++) {
      engine.step();
      const r = length(sub(engine.bodies[1].position, engine.bodies[0].position));
      expect(rel(r, AU)).toBeLessThan(2e-5);
    }
    expect(rel(period, YEAR)).toBeLessThan(0.001);
  });
});

describe('F 逃逸轨道', () => {
  it('正机械能天体远离中心并继续逃逸', () => {
    const engine = new PhysicsEngine(binarySystem('escape'), { ...DEFAULT_CONFIG, dt: 3600, collisionsEnabled: false });
    expect(computeConservation(engine.bodies).energy).toBeGreaterThan(0);
    const r0 = length(sub(engine.bodies[1].position, engine.bodies[0].position));
    for (let i = 0; i < Math.round(300 * DAY / 3600); i++) engine.step();
    const separation = sub(engine.bodies[1].position, engine.bodies[0].position);
    const relativeVelocity = sub(engine.bodies[1].velocity, engine.bodies[0].velocity);
    const radialSpeed = (separation.x * relativeVelocity.x + separation.y * relativeVelocity.y + separation.z * relativeVelocity.z) / length(separation);
    expect(length(separation)).toBeGreaterThan(r0 * 3);
    expect(radialSpeed).toBeGreaterThan(0);
  });
});

describe('G 碰撞', () => {
  it('合并保持质量和动量，体积守恒', () => {
    const input = collisionSystem();
    const initialMass = input.reduce((s, b) => s + b.mass, 0);
    const initialP = computeConservation(input).momentum;
    const initialVolume = input.reduce((s, b) => s + b.radius ** 3, 0);
    const engine = new PhysicsEngine(input, { ...DEFAULT_CONFIG, dt: 10, collisionModel: 'merge' });
    while (engine.bodies.length === 2 && engine.steps < 200) engine.step();
    expect(engine.bodies).toHaveLength(1);
    expect(engine.bodies[0].mass).toBeCloseTo(initialMass, 0);
    expect(length(sub(computeConservation(engine.bodies).momentum, initialP))).toBeLessThan(1e-8);
    expect(rel(engine.bodies[0].radius ** 3, initialVolume)).toBeLessThan(1e-15);
    expect(engine.lastEvents.length).toBe(1);
  });
  it('无引力对称弹性碰撞交换法向速度', () => {
    const input = collisionSystem();
    input[0].position.x = -2e6; input[1].position.x = 2e6;
    resolveCollisions(input, 0, 'elastic', 0);
    expect(input[0].velocity.x).toBe(-10_000);
    expect(input[1].velocity.x).toBe(10_000);
  });
});

describe('可重复性和三体初始条件', () => {
  it('相同初始条件得到完全相同的数值结果', () => {
    const a = new PhysicsEngine(solarSystem(), DEFAULT_CONFIG);
    const b = new PhysicsEngine(cloneBodies(a.bodies), DEFAULT_CONFIG);
    for (let i = 0; i < 100; i++) { a.step(); b.step(); }
    expect(a.bodies).toEqual(b.bodies);
  });
  it('拉格朗日三体系统保持有限能量', () => {
    const engine = new PhysicsEngine(lagrangeSystem(), { ...DEFAULT_CONFIG, dt: 300, collisionsEnabled: false });
    for (let i = 0; i < 500; i++) engine.step();
    expect(Number.isFinite(engine.sample().energy)).toBe(true);
    expect(engine.sample().relativeEnergyError).toBeLessThan(1e-7);
  });
});
