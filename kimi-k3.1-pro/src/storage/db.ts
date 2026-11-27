import Dexie from 'dexie';
import type { Table } from 'dexie';
import type { Experiment } from '../physics/types';

export class CosmosDatabase extends Dexie {
  experiments!: Table<Experiment, string>;
  constructor() {
    super('cosmos-laboratory');
    this.version(1).stores({ experiments: 'id, name, createdAt, updatedAt' });
  }
}
export const db = new CosmosDatabase();
export const saveExperiment = (experiment: Experiment) => db.experiments.put({ ...experiment, updatedAt: new Date().toISOString() });
export const listExperiments = () => db.experiments.orderBy('updatedAt').reverse().toArray();
export const deleteExperiment = (id: string) => db.experiments.delete(id);
