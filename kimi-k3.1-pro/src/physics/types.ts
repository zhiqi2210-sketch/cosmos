import type { Vec3 } from './vector';

export type BodyType = 'star' | 'planet' | 'moon' | 'asteroid' | 'comet' | 'blackHole';
export type Integrator = 'verlet' | 'euler';
export type CollisionModel = 'elastic' | 'inelastic' | 'merge';
export interface CelestialBody {
  id: string;
  name: string;
  type: BodyType;
  mass: number;
  radius: number;
  position: Vec3;
  velocity: Vec3;
  acceleration: Vec3;
  color: string;
  density: number;
  isStatic: boolean;
  collisionEnabled: boolean;
}
export interface EngineConfig {
  integrator: Integrator;
  dt: number;
  softening: number;
  collisionModel: CollisionModel;
  collisionsEnabled: boolean;
}
export interface Conservation {
  kinetic: number;
  potential: number;
  energy: number;
  momentum: Vec3;
  angularMomentum: Vec3;
  relativeEnergyError: number;
}
export interface BodySample {
  id: string;
  position: Vec3;
  speed: number;
  acceleration: number;
  kinetic: number;
  potential: number;
}
export interface SimulationSample extends Conservation {
  time: number;
  bodies: BodySample[];
}
export interface CollisionEvent {
  time: number;
  bodies: [string, string];
  model: CollisionModel;
  relativeSpeed: number;
}
export interface TrailPoint { x: number; y: number; z: number }
export interface Experiment {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  initialBodies: CelestialBody[];
  bodies: CelestialBody[];
  config: EngineConfig;
  time: number;
  samples: SimulationSample[];
}
