import { computeAccelerations } from './gravity';
import { integrate } from './integrators';
import { resolveCollisions } from './collisions';
import { computeConservation, sampleSystem } from './conservation';
import type { CelestialBody, CollisionEvent, EngineConfig, SimulationSample } from './types';
import { finite } from './vector';

export const cloneBodies = (bodies: CelestialBody[]) => bodies.map(b => ({
  ...b, position: { ...b.position }, velocity: { ...b.velocity }, acceleration: { ...b.acceleration },
}));

export class PhysicsEngine {
  bodies: CelestialBody[];
  config: EngineConfig;
  time = 0;
  steps = 0;
  initialEnergy: number;
  lastEvents: CollisionEvent[] = [];

  constructor(bodies: CelestialBody[], config: EngineConfig) {
    this.bodies = cloneBodies(bodies);
    this.config = { ...config };
    computeAccelerations(this.bodies, config.softening);
    this.initialEnergy = computeConservation(this.bodies, config.softening).energy;
  }

  step(): void {
    const { dt, softening, integrator } = this.config;
    if (!Number.isFinite(dt) || dt <= 0) throw new Error('时间步长必须是大于零的有限数');
    integrate(this.bodies, dt, softening, integrator);
    this.time += dt;
    this.steps++;
    this.lastEvents = this.config.collisionsEnabled
      ? resolveCollisions(this.bodies, this.time, this.config.collisionModel, softening) : [];
    for (const b of this.bodies) {
      if (b.mass <= 0 || !finite(b.position) || !finite(b.velocity) || !finite(b.acceleration)) {
        throw new Error(`数值失稳：${b.name} 出现无效状态。请减小时间步长或调整初始条件。`);
      }
    }
  }

  sample(): SimulationSample { return sampleSystem(this.time, this.bodies, this.config.softening, this.initialEnergy); }
  snapshot() { return { bodies: cloneBodies(this.bodies), config: { ...this.config }, time: this.time, initialEnergy: this.initialEnergy }; }
  restore(bodies: CelestialBody[], time = 0) {
    this.bodies = cloneBodies(bodies);
    this.time = time; this.steps = 0;
    computeAccelerations(this.bodies, this.config.softening);
    this.initialEnergy = computeConservation(this.bodies, this.config.softening).energy;
    this.lastEvents = [];
  }
}
