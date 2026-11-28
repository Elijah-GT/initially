import { describe, expect, it } from 'vitest';
import { formatSlots, parseAbbreviation } from './abbrev';

describe('parseAbbreviation', () => {
  it('reads a run of initials', () => {
    expect(formatSlots(parseAbbreviation('iwtgh'))).toBe('i w t g h');
  });

  it('alternates initials and spelled words', () => {
    expect(formatSlots(parseAbbreviation('iwtg home n'))).toBe('i w t g [home] n');
  });

  it('starts with a spelled word after a leading space', () => {
    expect(formatSlots(parseAbbreviation(' hi tm'))).toBe('[hi] t m');
  });

  it('treats repeated spaces as one', () => {
    expect(formatSlots(parseAbbreviation('iwtg  home'))).toBe('i w t g [home]');
  });

  it('ignores a trailing space while typing', () => {
    expect(formatSlots(parseAbbreviation('iwtg '))).toBe('i w t g');
  });

  it('lowercases and drops punctuation from initials', () => {
    expect(formatSlots(parseAbbreviation('IW,t'))).toBe('i w t');
  });

  it('keeps apostrophes and hyphens in spelled words', () => {
    expect(formatSlots(parseAbbreviation("i don't"))).toBe("i [don't]");
    expect(formatSlots(parseAbbreviation('a check-up'))).toBe('a [check-up]');
  });

  it('returns no slots for empty input', () => {
    expect(parseAbbreviation('')).toEqual([]);
    expect(parseAbbreviation('   ')).toEqual([]);
  });
});
