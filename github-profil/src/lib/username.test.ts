import { describe, expect, it } from 'vitest';
import { parseUsername } from './username';

describe('parseUsername', () => {
  it.each([
    ['octocat', 'octocat'],
    ['  @octocat ', 'octocat'],
    ['https://github.com/ada-dev', 'ada-dev'],
    ['github.com/ada-dev?tab=repositories', 'ada-dev'],
    ['a', 'a'],
    ['A1-b2-C3', 'A1-b2-C3'],
  ])('accepts %j', (raw, value) => {
    expect(parseUsername(raw)).toEqual({ ok: true, value });
  });

  it.each(['', '   ', '-start', 'end-', 'dou--ble', 'has space', 'émoji', 'a'.repeat(40), 'under_score'])('rejects %j', (raw) => {
    expect(parseUsername(raw).ok).toBe(false);
  });

  it('explains what is wrong', () => {
    expect(parseUsername('')).toEqual({ ok: false, error: 'Type a GitHub username.' });
    expect(parseUsername('x'.repeat(40))).toMatchObject({ error: expect.stringContaining('39') });
  });
});
