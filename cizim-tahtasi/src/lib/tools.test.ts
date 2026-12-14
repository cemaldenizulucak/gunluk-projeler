import { expect, it } from 'vitest';
import { toolForKey } from './tools';

it('maps keyboard shortcuts to tools, case-insensitively', () => {
  expect(toolForKey('p')).toBe('pen');
  expect(toolForKey('R')).toBe('rect');
  expect(toolForKey('e')).toBe('eraser');
  expect(toolForKey('z')).toBeUndefined();
});
