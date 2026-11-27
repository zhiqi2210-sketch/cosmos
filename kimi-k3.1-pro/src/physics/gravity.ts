import { G } from './constants';
import type { CelestialBody } from './types';
import { vec } from './vector';
import type { Vec3 } from './vector';

/** Pairwise Newtonian acceleration with Plummer softening: (r² + ε²)^(3/2).
 * Both members of a pair receive their force. Static bodies exert but do not respond.
 */
export function computeAccelerations(bodies: CelestialBody[], softening = 0): void {
  for (const b of bodies) { b.acceleration.x = 0; b.acceleration.y = 0; b.acceleration.z = 0; }
  const epsilonSq = softening * softening;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      const dx = b.position.x - a.position.x;
      const dy = b.position.y - a.position.y;
      const dz = b.position.z - a.position.z;
      const rSq = dx * dx + dy * dy + dz * dz;
      const denominator = Math.pow(rSq + epsilonSq, 1.5);
      if (denominator === 0 || !Number.isFinite(denominator)) continue;
      const factor = G / denominator;
      if (!a.isStatic) {
        const f = factor * b.mass;
        a.acceleration.x += dx * f; a.acceleration.y += dy * f; a.acceleration.z += dz * f;
      }
      if (!b.isStatic) {
        const f = factor * a.mass;
        b.acceleration.x -= dx * f; b.acceleration.y -= dy * f; b.acceleration.z -= dz * f;
      }
    }
  }
}

export function gravitationalForce(a: CelestialBody, b: CelestialBody, softening = 0): Vec3 {
  const dx = b.position.x - a.position.x;
  const dy = b.position.y - a.position.y;
  const dz = b.position.z - a.position.z;
  const rSq = dx * dx + dy * dy + dz * dz;
  const f = G * a.mass * b.mass / Math.pow(rSq + softening * softening, 1.5);
  return vec(dx * f, dy * f, dz * f);
}

export function gravitationalForceOn(body: CelestialBody, bodies: CelestialBody[], softening = 0): Vec3 {
  let x = 0, y = 0, z = 0;
  for (const other of bodies) {
    if (other.id === body.id) continue;
    const f = gravitationalForce(body, other, softening);
    x += f.x; y += f.y; z += f.z;
  }
  return vec(x, y, z);
}
