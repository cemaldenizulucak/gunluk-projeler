import { expect, it } from 'vitest';
import { formatTime, plural } from './format';

it('formats durations', () => {
  expect(formatTime(0)).toBe('0:00');
  expect(formatTime(65_000)).toBe('1:05');
  expect(formatTime(3_725_000)).toBe('1:02:05');
  expect(formatTime(-5)).toBe('0:00');
});

it('pluralises', () => {
  expect(plural(1, 'hint')).toBe('1 hint');
  expect(plural(2, 'hint')).toBe('2 hints');
});
