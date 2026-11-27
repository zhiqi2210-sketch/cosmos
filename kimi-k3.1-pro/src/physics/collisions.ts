import { computeAccelerations } from './gravity';
import type { CelestialBody, CollisionEvent, CollisionModel } from './types';
import { length, sub } from './vector';

/** Discrete overlap collisions; no continuous swept-volume or fragmentation model. */
export function resolveCollisions(bodies: CelestialBody[], time: number, model: CollisionModel, softening: number): CollisionEvent[] {
  const events: CollisionEvent[] = [];
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (!a?.collisionEnabled) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (!b?.collisionEnabled) continue;
      const delta = sub(b.position, a.position);
      const dist = length(delta);
      if (dist > a.radius + b.radius) continue;
      const nx = dist > 0 ? delta.x / dist : 1;
      const ny = dist > 0 ? delta.y / dist : 0;
      const nz = dist > 0 ? delta.z / dist : 0;
      const relativeVelocity = sub(b.velocity, a.velocity);
      const relativeSpeed = length(relativeVelocity);
      const normalSpeed = relativeVelocity.x * nx + relativeVelocity.y * ny + relativeVelocity.z * nz;
      events.push({ time, bodies: [a.id, b.id], model, relativeSpeed });
      const totalMass = a.mass + b.mass;
      const vx = (a.mass * a.velocity.x + b.mass * b.velocity.x) / totalMass;
      const vy = (a.mass * a.velocity.y + b.mass * b.velocity.y) / totalMass;
      const vz = (a.mass * a.velocity.z + b.mass * b.velocity.z) / totalMass;
      if (model === 'merge') {
        a.name = `${a.name} + ${b.name}`;
        a.mass = totalMass;
        a.velocity = { x: vx, y: vy, z: vz };
        a.position = {
          x: (a.position.x * (totalMass - b.mass) + b.position.x * b.mass) / totalMass,
          y: (a.position.y * (totalMass - b.mass) + b.position.y * b.mass) / totalMass,
          z: (a.position.z * (totalMass - b.mass) + b.position.z * b.mass) / totalMass,
        };
        a.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3); // volume conservation approximation
        a.density = a.mass / (4 / 3 * Math.PI * a.radius ** 3);
        bodies.splice(j, 1); j--;
        continue;
      }
      if (model === 'inelastic') {
        a.velocity = { x: vx, y: vy, z: vz };
        b.velocity = { x: vx, y: vy, z: vz };
      } else if (normalSpeed < 0) {
        // Frictionless 1D normal impulse, coefficient of restitution = 1.
        const invA = a.isStatic ? 0 : 1 / a.mass, invB = b.isStatic ? 0 : 1 / b.mass;
        const impulse = -2 * normalSpeed / (invA + invB || 1);
        if (!a.isStatic) { a.velocity.x -= impulse * invA * nx; a.velocity.y -= impulse * invA * ny; a.velocity.z -= impulse * invA * nz; }
        if (!b.isStatic) { b.velocity.x += impulse * invB * nx; b.velocity.y += impulse * invB * ny; b.velocity.z += impulse * invB * nz; }
      }
      // Positional correction prevents immediate repeated overlap; it is a contact approximation.
      const invA = a.isStatic ? 0 : 1 / a.mass, invB = b.isStatic ? 0 : 1 / b.mass;
      const sumInv = invA + invB || 1;
      const overlap = a.radius + b.radius - dist + Math.max(a.radius, b.radius) * 1e-6;
      a.position.x -= nx * overlap * invA / sumInv; a.position.y -= ny * overlap * invA / sumInv; a.position.z -= nz * overlap * invA / sumInv;
      b.position.x += nx * overlap * invB / sumInv; b.position.y += ny * overlap * invB / sumInv; b.position.z += nz * overlap * invB / sumInv;
    }
  }
  if (events.length) computeAccelerations(bodies, softening);
  return events;
}
