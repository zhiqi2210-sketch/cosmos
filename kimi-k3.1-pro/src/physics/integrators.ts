import { computeAccelerations } from './gravity';
import type { CelestialBody, Integrator } from './types';

export function semiImplicitEuler(bodies: CelestialBody[], dt: number, softening: number): void {
  computeAccelerations(bodies, softening);
  for (const b of bodies) {
    if (b.isStatic) continue;
    b.velocity.x += b.acceleration.x * dt;
    b.velocity.y += b.acceleration.y * dt;
    b.velocity.z += b.acceleration.z * dt;
    b.position.x += b.velocity.x * dt;
    b.position.y += b.velocity.y * dt;
    b.position.z += b.velocity.z * dt;
  }
}

/** Velocity Verlet: kick half-step, drift, recompute a(t+dt), kick half-step. */
export function velocityVerlet(bodies: CelestialBody[], dt: number, softening: number): void {
  const half = dt * 0.5;
  for (const b of bodies) {
    if (b.isStatic) continue;
    b.velocity.x += b.acceleration.x * half;
    b.velocity.y += b.acceleration.y * half;
    b.velocity.z += b.acceleration.z * half;
    b.position.x += b.velocity.x * dt;
    b.position.y += b.velocity.y * dt;
    b.position.z += b.velocity.z * dt;
  }
  computeAccelerations(bodies, softening);
  for (const b of bodies) {
    if (b.isStatic) continue;
    b.velocity.x += b.acceleration.x * half;
    b.velocity.y += b.acceleration.y * half;
    b.velocity.z += b.acceleration.z * half;
  }
}

export function integrate(bodies: CelestialBody[], dt: number, softening: number, method: Integrator): void {
  if (method === 'verlet') velocityVerlet(bodies, dt, softening);
  else semiImplicitEuler(bodies, dt, softening);
}
