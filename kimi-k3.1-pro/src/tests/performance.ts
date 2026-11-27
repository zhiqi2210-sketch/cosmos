import { PhysicsEngine } from '../physics/engine';
import { createBody } from '../celestial/body';
import { DEFAULT_CONFIG, solarSystem } from '../celestial/presets';
import { AU, EARTH_MASS, EARTH_RADIUS, G, SOLAR_MASS } from '../physics/constants';
import { vec } from '../physics/vector';

export function benchmarkPhysics(count: number, steps = 100) {
  const bodies = solarSystem();
  for (let i = bodies.length; i < count; i++) {
    const r = (1.3 + i * 0.055) * AU, a = i * 2.399963229728653;
    bodies.push(createBody({ name: `Benchmark ${i}`, type: 'asteroid', mass: EARTH_MASS * 1e-5, radius: EARTH_RADIUS * 0.1,
      position: vec(r * Math.cos(a), r * Math.sin(a), 0), velocity: vec(-Math.sqrt(G * SOLAR_MASS / r) * Math.sin(a), Math.sqrt(G * SOLAR_MASS / r) * Math.cos(a), 0) }));
  }
  const engine = new PhysicsEngine(bodies, { ...DEFAULT_CONFIG, collisionsEnabled: false });
  const start = performance.now();
  for (let i = 0; i < steps; i++) engine.step();
  const elapsed = performance.now() - start;
  return { bodies: count, steps, elapsedMs: elapsed, meanStepMs: elapsed / steps, operationsPerSecond: steps / elapsed * 1000 };
}
