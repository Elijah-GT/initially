import { describe, expect, it } from 'vitest';
import { parseAbbreviation } from '../core/abbrev';
import { matchesSlots } from '../core/verify';
import { SAMPLES } from './samples';

describe('Phase 0 samples', () => {
  it('has 20 items', () => {
    expect(SAMPLES).toHaveLength(20);
  });

  it('gives every item a history that never states the answer', () => {
    for (const s of SAMPLES) {
      expect(s.history?.length, s.target).toBeGreaterThan(0);
      expect(s.history!.join(' ').toLowerCase()).not.toContain(s.target.toLowerCase());
    }
  });

  it('each keyword input has exactly one spelled word and fits its target', () => {
    for (const s of SAMPLES) {
      const slots = parseAbbreviation(s.typedKeyword ?? '');
      expect(slots.filter((x) => x.kind === 'word'), s.typedKeyword).toHaveLength(1);
      expect(matchesSlots(s.target, slots), `${s.typedKeyword} -> ${s.target}`).toBe(true);
    }
  });

  it('each target fits what was typed', () => {
    for (const s of SAMPLES) expect(matchesSlots(s.target, parseAbbreviation(s.typed)), `${s.typed} -> ${s.target}`).toBe(true);
  });
});
