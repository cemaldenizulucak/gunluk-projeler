import { describe, expect, it } from 'vitest';
import { interpolate, usedVariables } from './variables';

describe('interpolate', () => {
  const vars = [
    { key: 'baseUrl', value: 'https://api.test' },
    { key: 'token', value: 'abc' },
  ];

  it('fills in known variables, with or without spaces', () => {
    expect(interpolate('{{baseUrl}}/users?t={{ token }}', vars)).toEqual({ result: 'https://api.test/users?t=abc', missing: [] });
  });

  it('leaves unknown variables in place and reports each once', () => {
    expect(interpolate('{{x}}/{{x}}/{{y}}', vars)).toEqual({ result: '{{x}}/{{x}}/{{y}}', missing: ['x', 'y'] });
  });

  it('ignores variables with an empty name', () => {
    expect(interpolate('{{a}}', [{ key: ' ', value: '1' }]).missing).toEqual(['a']);
  });

  it('lists used variable names', () => {
    expect(usedVariables('{{a}} {{b}} {{a}}')).toEqual(['a', 'b']);
  });
});
