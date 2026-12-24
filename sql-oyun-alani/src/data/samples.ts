import type { Database } from 'sql.js';
import type { SampleId } from '../engine/types';
import { buildBikes } from './bikes';
import { buildCoffee } from './coffee';

export interface Sample {
  name: string;
  about: string;
  build(db: Database): void;
}

export const SAMPLES: Record<SampleId, Sample> = {
  coffee: { name: 'Coffee roastery', about: 'Customers, coffees, orders and reviews of a small online roastery', build: buildCoffee },
  bikes: { name: 'City bikes', about: '20,000 bike trips in one year, with stations and daily weather', build: buildBikes },
};
