import type { Experiment, SimulationSample } from '../physics/types';
import { downloadFile } from './format';

const safe = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
export function exportSamplesCSV(samples: SimulationSample[], experimentName: string) {
  const header = ['time_s','body_id','x_m','y_m','z_m','speed_m_s','acceleration_m_s2','kinetic_J','potential_J','system_kinetic_J','system_potential_J','system_energy_J','relative_energy_error','momentum_x_kg_m_s','momentum_y_kg_m_s','momentum_z_kg_m_s','angular_momentum_x_kg_m2_s','angular_momentum_y_kg_m2_s','angular_momentum_z_kg_m2_s'];
  const lines = [header.join(',')];
  for (const sample of samples) for (const body of sample.bodies) lines.push([
    sample.time, body.id, body.position.x, body.position.y, body.position.z, body.speed, body.acceleration,
    body.kinetic, body.potential, sample.kinetic, sample.potential, sample.energy, sample.relativeEnergyError,
    sample.momentum.x, sample.momentum.y, sample.momentum.z,
    sample.angularMomentum.x, sample.angularMomentum.y, sample.angularMomentum.z,
  ].map(safe).join(','));
  downloadFile(`${experimentName}-data.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}
export function exportExperimentJSON(experiment: Experiment) {
  downloadFile(`${experiment.name}.json`, JSON.stringify({ ...experiment, exportedAt: new Date().toISOString(), schemaVersion: 1 }, null, 2), 'application/json');
}
