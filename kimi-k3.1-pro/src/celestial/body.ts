import type { BodyType, CelestialBody } from '../physics/types';
import { vec } from '../physics/vector';

export function createBody(input: Partial<CelestialBody> & { name: string; type: BodyType; mass: number; radius: number }): CelestialBody {
  return {
    id: input.id ?? globalThis.crypto.randomUUID(),
    name: input.name, type: input.type, mass: input.mass, radius: input.radius,
    position: input.position ? { ...input.position } : vec(),
    velocity: input.velocity ? { ...input.velocity } : vec(),
    acceleration: input.acceleration ? { ...input.acceleration } : vec(),
    color: input.color ?? '#9eb8d5',
    density: input.density ?? input.mass / (4 / 3 * Math.PI * input.radius ** 3),
    isStatic: input.isStatic ?? false,
    collisionEnabled: input.collisionEnabled ?? true,
  };
}

export function validateBody(body: CelestialBody): string | null {
  if (!body.name.trim()) return '请输入天体名称';
  if (!Number.isFinite(body.mass) || body.mass <= 0) return '质量必须为大于零的有限值';
  if (!Number.isFinite(body.radius) || body.radius <= 0) return '半径必须为大于零的有限值';
  if (![...Object.values(body.position), ...Object.values(body.velocity)].every(Number.isFinite)) return '位置和速度必须是有限数值';
  return null;
}
