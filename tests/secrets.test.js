import { interpolate } from '../src/secrets.js';

describe('interpolate()', () => {
  test('replaces a single placeholder', () => {
    const result = interpolate('token={{MY_TOKEN}}', { MY_TOKEN: 'abc123' });
    expect(result).toBe('token=abc123');
  });

  test('replaces multiple different placeholders', () => {
    const result = interpolate('{{A}} and {{B}}', { A: 'hello', B: 'world' });
    expect(result).toBe('hello and world');
  });

  test('throws a clear error when placeholder has no matching secret', () => {
    expect(() => interpolate('{{MISSING}}', {})).toThrow(/MISSING/);
  });

  test('leaves text without placeholders unchanged', () => {
    const result = interpolate('no placeholders here', {});
    expect(result).toBe('no placeholders here');
  });

  test('replaces the same placeholder multiple times', () => {
    const result = interpolate('{{X}} + {{X}}', { X: '42' });
    expect(result).toBe('42 + 42');
  });
});
