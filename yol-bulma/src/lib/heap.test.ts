import { describe, expect, it } from 'vitest';
import { MinHeap } from './heap';
import { rng } from './maze';

describe('MinHeap', () => {
  it('pops values in priority order', () => {
    const h = new MinHeap();
    const rand = rng(7);
    const prios = Array.from({ length: 200 }, () => Math.floor(rand() * 50));
    prios.forEach((p, i) => h.push(i, p));
    const out: number[] = [];
    while (h.size) out.push(prios[h.pop()!]!);
    expect(out).toEqual([...prios].sort((a, b) => a - b));
    expect(h.pop()).toBeUndefined();
  });

  it('breaks ties by the tie value, then by insertion order', () => {
    const h = new MinHeap();
    h.push(1, 5, 3);
    h.push(2, 5, 1);
    h.push(3, 5, 1);
    expect([h.pop(), h.pop(), h.pop()]).toEqual([2, 3, 1]);
  });
});
