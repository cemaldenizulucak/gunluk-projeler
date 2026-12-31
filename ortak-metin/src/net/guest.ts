import type { OpenBus } from './bus';
import { Peer } from './peer';

const NAMES = ['Cem', 'Dora', 'Emil', 'Filiz', 'Goran', 'Hana'];

/** An extra browser window. It saves nothing itself and gets the text from the others. */
export const newGuest = (openBus: OpenBus) =>
  new Peer({ name: NAMES[Math.floor(Math.random() * NAMES.length)]!, openBus, docId: null, owner: false });
