import { G } from './constants';
import type { BodySample, CelestialBody, Conservation, SimulationSample } from './types';
import { cross, vec } from './vector';

/** Softened potential is consistent with the Plummer-softened acceleration. */
export function computeConservation(bodies: CelestialBody[], softening = 0, referenceEnergy?: number): Conservation {
  let kinetic = 0, potential = 0;
  const momentum = vec(), angularMomentum = vec();
  for (const b of bodies) {
    const v = b.velocity;
    kinetic += 0.5 * b.mass * (v.x * v.x + v.y * v.y + v.z * v.z);
    momentum.x += b.mass * v.x; momentum.y += b.mass * v.y; momentum.z += b.mass * v.z;
    const l = cross(b.position, { x: b.mass * v.x, y: b.mass * v.y, z: b.mass * v.z });
    angularMomentum.x += l.x; angularMomentum.y += l.y; angularMomentum.z += l.z;
  }
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      const dx = b.position.x - a.position.x, dy = b.position.y - a.position.y, dz = b.position.z - a.position.z;
      potential -= G * a.mass * b.mass / Math.sqrt(dx * dx + dy * dy + dz * dz + softening * softening);
    }
  }
  const energy = kinetic + potential;
  const reference = referenceEnergy ?? energy;
  return { kinetic, potential, energy, momentum, angularMomentum,
    relativeEnergyError: reference === 0 ? 0 : Math.abs((energy - reference) / reference) };
}

export function bodyPotential(id: string, bodies: CelestialBody[], softening = 0): number {
  const body = bodies.find(b => b.id === id);
  if (!body) return 0;
  let potential = 0;
  for (const other of bodies) {
    if (other.id === id) continue;
    const dx = other.position.x - body.position.x, dy = other.position.y - body.position.y, dz = other.position.z - body.position.z;
    potential -= G * body.mass * other.mass / Math.sqrt(dx * dx + dy * dy + dz * dz + softening * softening);
  }
  return potential;
}

export function sampleSystem(time: number, bodies: CelestialBody[], softening: number, referenceEnergy: number): SimulationSample {
  const conserved = computeConservation(bodies, softening, referenceEnergy);
  const samples: BodySample[] = bodies.map(b => ({
    id: b.id,
    position: { ...b.position },
    speed: Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z),
    acceleration: Math.hypot(b.acceleration.x, b.acceleration.y, b.acceleration.z),
    kinetic: 0.5 * b.mass * (b.velocity.x ** 2 + b.velocity.y ** 2 + b.velocity.z ** 2),
    potential: bodyPotential(b.id, bodies, softening),
  }));
  return { ...conserved, time, bodies: samples };
}
