import { useSyncExternalStore } from 'react';
import type { Peer } from '../net/peer';

export const usePeer = (peer: Peer) => useSyncExternalStore(peer.subscribe, peer.getView);

export const whoClass = (name: string) => (name === 'Ada' || name === 'Ben' ? `who-${name}` : 'who-guest');

export const plural = (n: number, word: string) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;
