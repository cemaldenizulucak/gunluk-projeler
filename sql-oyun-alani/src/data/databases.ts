import { SAMPLES } from './samples';

export const DB_IDS = ['coffee', 'bikes', 'own'] as const;
export type DbId = (typeof DB_IDS)[number];
export const dbName = (id: DbId) => (id === 'own' ? 'My database' : SAMPLES[id].name);
