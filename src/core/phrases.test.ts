import { describe, expect, it } from 'vitest';
import { parseAbbreviation } from './abbrev';
import { findPhrases, fitsPrefix, mergePhrases, phraseId, recordPhrase, type Phrase } from './phrases';

const p = (text: string, uses = 0, lastUsed = 0): Phrase => ({ text, uses, lastUsed });

describe('fitsPrefix', () => {
  it('matches the first words against the slots', () => {
    expect(fitsPrefix('I want to go home', parseAbbreviation('iwt'))).toBe(true);
    expect(fitsPrefix('I want to go home', parseAbbreviation('iwx'))).toBe(false);
    expect(fitsPrefix('I want', parseAbbreviation('iwtg'))).toBe(false);
  });

  it('lets the last spelled word be unfinished, but not earlier ones', () => {
    expect(fitsPrefix('I want to go home', parseAbbreviation('iwtg ho'))).toBe(true);
    expect(fitsPrefix('Tell Maria I said hello', parseAbbreviation('t mar ish'))).toBe(false);
    expect(fitsPrefix('Tell Maria I said hello', parseAbbreviation('t maria is'))).toBe(true);
  });
});

describe('findPhrases', () => {
  const saved = [p('I want to go home', 3, 10), p('I want to go out', 5, 5), p('I want tea', 9, 1), p('Yes please')];

  it('puts exact fits before completions, most used first', () => {
    expect(findPhrases(saved, parseAbbreviation('iwtgh'), 5)).toEqual(['I want to go home']);
    expect(findPhrases(saved, parseAbbreviation('iwt'), 5)).toEqual(['I want tea', 'I want to go out', 'I want to go home']);
  });

  it('respects the limit and finds nothing for empty input', () => {
    expect(findPhrases(saved, parseAbbreviation('iw'), 1)).toEqual(['I want tea']);
    expect(findPhrases(saved, [], 5)).toEqual([]);
  });
});

describe('recordPhrase', () => {
  it('adds new sentences and bumps existing ones regardless of punctuation and case', () => {
    let list = recordPhrase([], 'I want to go home', 1);
    list = recordPhrase(list, 'i want to go home.', 2);
    expect(list).toEqual([{ text: 'I want to go home', uses: 2, lastUsed: 2 }]);
    expect(recordPhrase(list, '   ', 3)).toBe(list);
  });
});

describe('mergePhrases', () => {
  it('keeps one entry per sentence with the higher count and later use', () => {
    const merged = mergePhrases([p('I want to go home', 2, 50), p('Yes please')], [p('i want to go home.', 5, 10), p('Thanks', 1, 3)]);
    expect(merged).toEqual([p('I want to go home', 5, 50), p('Yes please'), p('Thanks', 1, 3)]);
  });
});

describe('phraseId', () => {
  it('is stable across punctuation and case, distinct for different sentences, and fits the rules pattern', () => {
    expect(phraseId('I want to go home')).toBe(phraseId('i want to go home!'));
    expect(phraseId('I want to go home')).not.toBe(phraseId('I want to go out'));
    expect(phraseId('Hello')).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });
});
