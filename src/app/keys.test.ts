import { describe, expect, it } from 'vitest';
import { applyKey, KEY_ROWS, type ScreenKey } from './keys';

describe('applyKey', () => {
  it('types, spaces, deletes and clears like the physical keyboard', () => {
    const keys: ScreenKey[] = [
      { kind: 'char', char: 'i' },
      { kind: 'char', char: 'w' },
      { kind: 'space' },
      { kind: 'char', char: 'h' },
      { kind: 'char', char: 'o' },
      { kind: 'char', char: 'x' },
      { kind: 'back' },
    ];
    const typed = keys.reduce(applyKey, '');
    expect(typed).toBe('iw ho');
    expect(applyKey(typed, { kind: 'clear' })).toBe('');
    expect(applyKey('', { kind: 'back' })).toBe('');
  });

  it('has every letter once', () => {
    const letters = KEY_ROWS.flat().filter((k) => /[a-z]/.test(k));
    expect(new Set(letters).size).toBe(26);
    expect(letters).toHaveLength(26);
  });
});
