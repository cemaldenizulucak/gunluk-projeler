import type { AlgorithmId, AlgorithmInfo, Step } from './types';

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);

function* bubble(a: number[]): Generator<Step, void, void> {
  const n = a.length;
  for (let end = n - 1; end > 0; end--) {
    let swapped = false;
    for (let i = 0; i < end; i++) {
      yield { kind: 'compare', i, j: i + 1, line: 3 };
      if (a[i]! > a[i + 1]!) {
        [a[i], a[i + 1]] = [a[i + 1]!, a[i]!];
        swapped = true;
        yield { kind: 'swap', i, j: i + 1, line: 4 };
      }
    }
    if (!swapped) {
      yield { kind: 'sorted', indices: range(0, end + 1), line: 6 };
      return;
    }
    yield { kind: 'sorted', indices: [end], line: 5 };
  }
  yield { kind: 'sorted', indices: [0], line: 5 };
}

function* selection(a: number[]): Generator<Step, void, void> {
  const n = a.length;
  for (let i = 0; i < n - 1; i++) {
    let min = i;
    yield { kind: 'pivot', i: min, line: 1 };
    for (let j = i + 1; j < n; j++) {
      yield { kind: 'compare', i: j, j: min, line: 3 };
      if (a[j]! < a[min]!) {
        min = j;
        yield { kind: 'pivot', i: min, line: 4 };
      }
    }
    if (min !== i) {
      [a[i], a[min]] = [a[min]!, a[i]!];
      yield { kind: 'swap', i, j: min, line: 5 };
    }
    yield { kind: 'sorted', indices: [i], line: 5 };
  }
  yield { kind: 'sorted', indices: [n - 1], line: 5 };
}

function* insertion(a: number[]): Generator<Step, void, void> {
  const n = a.length;
  for (let i = 1; i < n; i++) {
    let j = i;
    while (j > 0) {
      yield { kind: 'compare', i: j - 1, j, line: 3 };
      if (a[j - 1]! <= a[j]!) break;
      [a[j - 1], a[j]] = [a[j]!, a[j - 1]!];
      yield { kind: 'swap', i: j - 1, j, line: 4 };
      j--;
    }
  }
  yield { kind: 'sorted', indices: range(0, n), line: 6 };
}

function* merge(a: number[]): Generator<Step, void, void> {
  function* sort(lo: number, hi: number): Generator<Step, void, void> {
    if (hi - lo < 1) return;
    const mid = (lo + hi) >> 1;
    yield* sort(lo, mid);
    yield* sort(mid + 1, hi);
    yield { kind: 'range', lo, hi, line: 4 };
    const left = a.slice(lo, mid + 1);
    const right = a.slice(mid + 1, hi + 1);
    let i = 0;
    let j = 0;
    let k = lo;
    while (i < left.length && j < right.length) {
      yield { kind: 'compare', i: lo + i, j: mid + 1 + j, line: 6 };
      // `<=` keeps equal elements in their original order (stable).
      const v = left[i]! <= right[j]! ? left[i++]! : right[j++]!;
      a[k] = v;
      yield { kind: 'write', i: k++, value: v, line: 7 };
    }
    while (i < left.length) {
      a[k] = left[i++]!;
      yield { kind: 'write', i: k, value: a[k++]!, line: 8 };
    }
    while (j < right.length) {
      a[k] = right[j++]!;
      yield { kind: 'write', i: k, value: a[k++]!, line: 8 };
    }
  }
  yield* sort(0, a.length - 1);
  yield { kind: 'sorted', indices: range(0, a.length), line: 9 };
}

function* quick(a: number[]): Generator<Step, void, void> {
  function* sort(lo: number, hi: number): Generator<Step, void, void> {
    if (lo > hi) return;
    if (lo === hi) {
      yield { kind: 'sorted', indices: [lo], line: 1 };
      return;
    }
    yield { kind: 'range', lo, hi, line: 2 };
    // Lomuto partition with the last element as pivot: simple to follow, and it shows the O(n²) case on sorted input.
    yield { kind: 'pivot', i: hi, line: 2 };
    let store = lo;
    for (let i = lo; i < hi; i++) {
      yield { kind: 'compare', i, j: hi, line: 4 };
      if (a[i]! < a[hi]!) {
        if (i !== store) {
          [a[i], a[store]] = [a[store]!, a[i]!];
          yield { kind: 'swap', i, j: store, line: 5 };
        }
        store++;
      }
    }
    if (store !== hi) {
      [a[store], a[hi]] = [a[hi]!, a[store]!];
      yield { kind: 'swap', i: store, j: hi, line: 6 };
    }
    yield { kind: 'sorted', indices: [store], line: 6 };
    yield* sort(lo, store - 1);
    yield* sort(store + 1, hi);
  }
  yield* sort(0, a.length - 1);
}

function* heap(a: number[]): Generator<Step, void, void> {
  const n = a.length;
  function* siftDown(root: number, size: number): Generator<Step, void, void> {
    for (;;) {
      const l = 2 * root + 1;
      const r = l + 1;
      let big = root;
      if (l < size) {
        yield { kind: 'compare', i: l, j: big, line: 7 };
        if (a[l]! > a[big]!) big = l;
      }
      if (r < size) {
        yield { kind: 'compare', i: r, j: big, line: 7 };
        if (a[r]! > a[big]!) big = r;
      }
      if (big === root) return;
      [a[root], a[big]] = [a[big]!, a[root]!];
      yield { kind: 'swap', i: root, j: big, line: 8 };
      root = big;
    }
  }
  yield { kind: 'range', lo: 0, hi: n - 1, line: 1 };
  for (let i = (n >> 1) - 1; i >= 0; i--) yield* siftDown(i, n);
  for (let end = n - 1; end > 0; end--) {
    [a[0], a[end]] = [a[end]!, a[0]!];
    yield { kind: 'swap', i: 0, j: end, line: 3 };
    yield { kind: 'sorted', indices: [end], line: 3 };
    yield { kind: 'range', lo: 0, hi: end - 1, line: 4 };
    yield* siftDown(0, end);
  }
  if (n > 0) yield { kind: 'sorted', indices: [0], line: 4 };
}

export const ALGORITHMS: AlgorithmInfo[] = [
  {
    id: 'bubble',
    name: 'Bubble sort',
    summary: 'Walks the array again and again, swapping neighbours that are out of order. The largest value "bubbles" to the end on every pass; a pass with no swaps means the array is sorted.',
    best: 'O(n)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    stable: true,
    inPlace: true,
    run: bubble,
    code: [
      'for end = n-1 down to 1',
      '  swapped = false',
      '  for i = 0 to end-1',
      '    if a[i] > a[i+1]',
      '      swap a[i], a[i+1]; swapped = true',
      '  a[end] is in place',
      '  if not swapped: stop (already sorted)',
    ],
  },
  {
    id: 'selection',
    name: 'Selection sort',
    summary: 'Finds the smallest value in the unsorted part and swaps it to the front. Always does about n²/2 comparisons, but at most n−1 swaps.',
    best: 'O(n²)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    stable: false,
    inPlace: true,
    run: selection,
    code: [
      'for i = 0 to n-2',
      '  min = i',
      '  for j = i+1 to n-1',
      '    if a[j] < a[min]',
      '      min = j',
      '  swap a[i], a[min]   // a[i] is in place',
    ],
  },
  {
    id: 'insertion',
    name: 'Insertion sort',
    summary: 'Grows a sorted prefix one item at a time, sliding each new item left until it fits. Very fast on nearly sorted data, which is why real libraries use it for small slices.',
    best: 'O(n)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    stable: true,
    inPlace: true,
    run: insertion,
    code: [
      'for i = 1 to n-1',
      '  j = i',
      '  while j > 0',
      '    if a[j-1] <= a[j]: break',
      '    swap a[j-1], a[j]',
      '    j = j - 1',
      'done',
    ],
  },
  {
    id: 'merge',
    name: 'Merge sort',
    summary: 'Splits the array in halves until each piece has one item, then merges sorted pieces back together. Guaranteed O(n log n) and stable, at the cost of an extra buffer.',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n log n)',
    space: 'O(n)',
    stable: true,
    inPlace: false,
    run: merge,
    code: [
      'sort(lo, hi):',
      '  if lo >= hi: return',
      '  mid = (lo + hi) / 2',
      '  sort(lo, mid); sort(mid+1, hi)',
      '  merge(lo, mid, hi):',
      '    copy both halves to buffers',
      '    take the smaller head (left on ties)',
      '    write it back to a[k++]',
      '    copy what is left',
      'done',
    ],
  },
  {
    id: 'quick',
    name: 'Quick sort',
    summary: 'Picks a pivot (here: the last item), moves smaller items to its left, and recurses on both sides. Usually the fastest in practice, but this pivot choice hits O(n²) on sorted input. Try "Nearly sorted" in Race mode.',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n²)',
    space: 'O(log n)',
    stable: false,
    inPlace: true,
    run: quick,
    code: [
      'sort(lo, hi):',
      '  if lo >= hi: return',
      '  pivot = a[hi]; store = lo',
      '  for i = lo to hi-1',
      '    if a[i] < pivot',
      '      swap a[i], a[store]; store++',
      '  swap a[store], a[hi]   // pivot in place',
      '  sort(lo, store-1); sort(store+1, hi)',
    ],
  },
  {
    id: 'heap',
    name: 'Heap sort',
    summary: 'Turns the array into a max-heap, then repeatedly swaps the largest item (the root) to the end and repairs the heap. O(n log n) in every case with no extra memory.',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n log n)',
    space: 'O(1)',
    stable: false,
    inPlace: true,
    run: heap,
    code: [
      'build max-heap:',
      '  for i = n/2-1 down to 0: siftDown(i, n)',
      'for end = n-1 down to 1',
      '  swap a[0], a[end]   // max goes to the end',
      '  siftDown(0, end)',
      '',
      'siftDown(root, size):',
      '  big = larger of root and its children',
      '  if big != root: swap, root = big, repeat',
    ],
  },
];

export const ALGORITHM_IDS = ALGORITHMS.map((a) => a.id);

export function getAlgorithm(id: AlgorithmId): AlgorithmInfo {
  return ALGORITHMS.find((a) => a.id === id)!;
}

export function isAlgorithmId(v: unknown): v is AlgorithmId {
  return typeof v === 'string' && (ALGORITHM_IDS as string[]).includes(v);
}
