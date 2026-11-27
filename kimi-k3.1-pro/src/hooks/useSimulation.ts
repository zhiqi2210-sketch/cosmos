import { useCallback, useEffect, useRef, useState } from 'react';
import { PhysicsEngine, cloneBodies } from '../physics/engine';
import { computeAccelerations } from '../physics/gravity';
import { sampleSystem } from '../physics/conservation';
import type { CelestialBody, CollisionEvent, EngineConfig, Experiment, SimulationSample } from '../physics/types';
import type { Vec3 } from '../physics/vector';
import { DEFAULT_CONFIG } from '../celestial/presets';

export interface SimulationSnapshot {
  bodies: CelestialBody[]; time: number; sample: SimulationSample; samples: SimulationSample[];
  trails: Record<string, Vec3[]>; running: boolean; speed: number; config: EngineConfig;
  experimentName: string; selectedId: string | null; error: string | null; events: CollisionEvent[];
  dirty: boolean;
}
const snapshot = (engine: PhysicsEngine, initial: CelestialBody[]): SimulationSnapshot => ({
  bodies: cloneBodies(engine.bodies), time: 0, sample: engine.sample(), samples: [engine.sample()], trails: {},
  running: false, speed: 3600, config: { ...engine.config }, experimentName: '太阳系 · 基础实验',
  selectedId: initial[1]?.id ?? initial[0]?.id ?? null, error: null, events: [], dirty: false,
});

export function useSimulation(initialBodies: CelestialBody[]) {
  const engineRef = useRef(new PhysicsEngine(initialBodies, DEFAULT_CONFIG));
  const initialRef = useRef(cloneBodies(initialBodies));
  const [state, setState] = useState<SimulationSnapshot>(() => snapshot(engineRef.current, initialBodies));
  const stateRef = useRef(state);
  stateRef.current = state;
  const accumulatorRef = useRef(0);

  const publish = useCallback((patch: Partial<SimulationSnapshot> = {}, addSample = false) => {
    const engine = engineRef.current;
    const previous = stateRef.current;
    const sample = engine.sample();
    const samples = addSample ? [...previous.samples, sample].slice(-3000) : previous.samples;
    const trails = addSample ? { ...previous.trails } : previous.trails;
    if (addSample) for (const body of engine.bodies) {
      trails[body.id] = [...(trails[body.id] ?? []), { ...body.position }].slice(-2000);
    }
    const next: SimulationSnapshot = { ...previous, bodies: cloneBodies(engine.bodies), time: engine.time,
      sample, samples, trails, config: { ...engine.config }, dirty: addSample ? true : previous.dirty, ...patch };
    stateRef.current = next; setState(next);
  }, []);

  useEffect(() => {
    let raf = 0, previousTime = 0, lastPublish = 0, lastSample = 0;
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const elapsed = previousTime ? Math.min((now - previousTime) / 1000, 0.1) : 0;
      previousTime = now;
      const current = stateRef.current;
      if (!current.running || current.error) return;
      accumulatorRef.current += elapsed * current.speed;
      const dt = current.config.dt;
      const steps = Math.min(Math.floor(accumulatorRef.current / dt), 1000);
      if (steps <= 0 && now - lastPublish < 100) return;
      try {
        const stepEvents: CollisionEvent[] = [];
        const computeStarted = performance.now();
        let completedSteps = 0;
        for (let i = 0; i < steps; i++) {
          engineRef.current.step(); completedSteps++;
          if (engineRef.current.lastEvents.length) { stepEvents.push(...engineRef.current.lastEvents); break; }
          if (performance.now() - computeStarted > 8) break; // keep rendering and controls responsive
        }
        accumulatorRef.current -= completedSteps * dt;
        const eventPatch = stepEvents.length ? { events: [...stateRef.current.events, ...stepEvents].slice(-20) } : {};
        if (now - lastSample >= 350 && completedSteps > 0) { publish(eventPatch, true); lastSample = now; }
        else if (now - lastPublish >= 60 || steps > 0) { publish(); lastPublish = now; }
      } catch (error) {
        publish({ running: false, error: error instanceof Error ? error.message : '模拟发生未知错误' });
      }
    };
    raf = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(raf); };
  }, [publish]);

  const play = useCallback(() => { stateRef.current.error = null; publish({ running: !stateRef.current.running, error: null }); }, [publish]);
  const step = useCallback(() => {
    try { engineRef.current.step(); publish({ running: false, dirty: true, events: engineRef.current.lastEvents }, true); }
    catch (error) { publish({ error: error instanceof Error ? error.message : '积分失败' }); }
  }, [publish]);
  const reset = useCallback(() => {
    engineRef.current.restore(initialRef.current);
    accumulatorRef.current = 0;
    publish({ running: false, samples: [], trails: {}, events: [], error: null, dirty: false }, true);
  }, [publish]);
  const updateBody = useCallback((id: string, patch: Partial<CelestialBody>) => {
    const body = engineRef.current.bodies.find(b => b.id === id);
    if (!body) return;
    Object.assign(body, patch);
    if (patch.mass !== undefined || patch.radius !== undefined) body.density = body.mass / (4 / 3 * Math.PI * body.radius ** 3);
    if (patch.position || patch.velocity || patch.isStatic !== undefined || patch.mass !== undefined) {
      engineRef.current.bodies = engineRef.current.bodies.map(b => {
        if (b.id !== id) return b;
        const updated = { ...b, ...patch,
          position: { ...b.position, ...patch.position }, velocity: { ...b.velocity, ...patch.velocity },
          acceleration: { ...b.acceleration, ...patch.acceleration } };
        updated.density = updated.mass / (4 / 3 * Math.PI * updated.radius ** 3);
        return updated;
      });
    }
    computeAccelerations(engineRef.current.bodies, engineRef.current.config.softening);
    engineRef.current.initialEnergy = engineRef.current.sample().energy;
    publish({ running: false, samples: [], trails: {}, events: [], dirty: true }, true);
  }, [publish]);
  const addBody = useCallback((body: CelestialBody) => {
    engineRef.current.bodies.push({ ...body, position: { ...body.position }, velocity: { ...body.velocity }, acceleration: { ...body.acceleration } });
    computeAccelerations(engineRef.current.bodies, engineRef.current.config.softening);
    publish({ selectedId: body.id, running: false, samples: [], trails: {}, dirty: true }, true);
  }, [publish]);
  const removeBody = useCallback((id: string) => {
    engineRef.current.bodies = engineRef.current.bodies.filter(b => b.id !== id);
    computeAccelerations(engineRef.current.bodies, engineRef.current.config.softening);
    publish({ selectedId: engineRef.current.bodies[0]?.id ?? null, running: false, samples: [], trails: {}, dirty: true }, true);
  }, [publish]);
  const duplicateBody = useCallback((id: string) => {
    const original = engineRef.current.bodies.find(b => b.id === id);
    if (!original) return;
    addBody({ ...original, id: crypto.randomUUID(), name: `${original.name} 副本`, position: { ...original.position, z: original.position.z + original.radius * 4 } });
  }, [addBody]);
  const updateConfig = useCallback((patch: Partial<EngineConfig>) => {
    Object.assign(engineRef.current.config, patch);
    computeAccelerations(engineRef.current.bodies, engineRef.current.config.softening);
    engineRef.current.initialEnergy = engineRef.current.sample().energy;
    publish({ running: false, samples: [], trails: {}, dirty: true }, true);
  }, [publish]);
  const setSpeed = useCallback((speed: number) => publish({ speed }), [publish]);
  const select = useCallback((selectedId: string | null) => publish({ selectedId }), [publish]);
  const clearTrails = useCallback(() => publish({ trails: {} }), [publish]);
  const setName = useCallback((experimentName: string) => publish({ experimentName, dirty: true }), [publish]);
  const loadBodies = useCallback((bodies: CelestialBody[], config: EngineConfig, name: string, time = 0, samples: SimulationSample[] = []) => {
    engineRef.current.config = { ...config };
    engineRef.current.restore(bodies, time);
    accumulatorRef.current = 0;
    initialRef.current = cloneBodies(bodies);
    const initialSample = samples.at(-1) ?? sampleSystem(time, engineRef.current.bodies, config.softening, engineRef.current.initialEnergy);
    publish({ experimentName: name, selectedId: bodies[1]?.id ?? bodies[0]?.id ?? null, running: false, speed: Math.max(1, Math.min(10000, 3600 / config.dt)), samples: samples.length ? samples : [initialSample], trails: {}, events: [], error: null, dirty: false });
  }, [publish]);
  const saveRecord = useCallback((): Experiment => ({
    id: crypto.randomUUID(), name: stateRef.current.experimentName,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    initialBodies: cloneBodies(initialRef.current), bodies: cloneBodies(engineRef.current.bodies),
    config: { ...engineRef.current.config }, time: engineRef.current.time, samples: stateRef.current.samples,
  }), []);
  const loadRecord = useCallback((record: Experiment) => {
    engineRef.current.config = { ...record.config };
    engineRef.current.bodies = cloneBodies(record.bodies);
    engineRef.current.time = record.time;
    accumulatorRef.current = 0;
    computeAccelerations(engineRef.current.bodies, record.config.softening);
    engineRef.current.initialEnergy = record.samples[0]?.energy ?? engineRef.current.sample().energy;
    initialRef.current = cloneBodies(record.initialBodies);
    publish({ experimentName: record.name, selectedId: record.bodies[1]?.id ?? record.bodies[0]?.id ?? null, running: false,
      samples: record.samples.length ? record.samples : [engineRef.current.sample()], trails: {}, events: [], error: null, dirty: false });
  }, [publish]);
  const clearEvents = useCallback(() => publish({ events: [] }), [publish]);
  return { state, play, step, reset, updateBody, addBody, removeBody, duplicateBody, updateConfig,
    setSpeed, select, clearTrails, setName, loadBodies, saveRecord, loadRecord, clearEvents };
}
export type SimulationController = ReturnType<typeof useSimulation>;
