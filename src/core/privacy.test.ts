import { describe, expect, it } from 'vitest';
import { DEMO_PROFILE } from '../probe/samples';
import { countTerms, privateTerms, scrub } from './privacy';

describe('privateTerms', () => {
  it('finds names, ages and acronyms but not sentence starts or "I"', () => {
    expect(privateTerms(DEMO_PROFILE).sort()).toEqual(['61', 'ALS', 'Ben', 'Linda', 'Maria', 'Rosa', 'Sam'].sort());
  });

  it('handles possessives and an empty profile', () => {
    expect(privateTerms("Call my son, Ben's phone works.")).toEqual(['Ben']);
    expect(privateTerms('')).toEqual([]);
  });
});

describe('scrub and countTerms', () => {
  const terms = ['Sam', 'Rosa', '61'];

  it('replaces whole words in any case and counts them', () => {
    expect(scrub("Hi Sam, it's rosa. Sam's 61.", terms)).toEqual({ text: "Hi [private], it's [private]. [private]'s [private].", removed: 4 });
    expect(countTerms("Hi Sam, it's rosa.", terms)).toBe(2);
  });

  it('leaves words that only contain a term alone', () => {
    expect(scrub('Samuel brought a rosary at 610', terms).removed).toBe(0);
    expect(scrub('anything', []).text).toBe('anything');
  });
});
