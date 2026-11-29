import { describe, expect, it } from 'vitest';
import { parseAbbreviation } from './abbrev';
import { checkCandidates, fitScore, initialsOf, matchesSlots, normalizeSentence, rankByFit, sentenceWords, wordDifferences } from './verify';

describe('fitScore and rankByFit', () => {
  const s = parseAbbreviation('ys oatmeal p');

  it('scores matching positions and penalises length differences', () => {
    expect(fitScore('Yes, some oatmeal please', s)).toBe(4);
    expect(fitScore('Yes, oatmeal sounds perfect', s)).toBe(2);
    expect(fitScore('Yes oatmeal please', s)).toBe(0.5);
  });

  it('orders by fit, keeps sentences with the spelled word, drops weak fits and repeats', () => {
    expect(
      rankByFit(['Oatmeal, thanks', 'Yes, oatmeal please', 'Yes, some oatmeal please', 'yes, some oatmeal please!', 'Yes, some toast please', 'Yes, some oatmeal, please, quickly'], s),
    ).toEqual(['Yes, some oatmeal please', 'Yes, some oatmeal, please, quickly']);
  });
});

const slots = (input: string) => parseAbbreviation(input);

describe('sentenceWords', () => {
  it('strips surrounding punctuation and keeps inner apostrophes and hyphens', () => {
    expect(sentenceWords('"I’m fine," she said. A check-up?')).toEqual(["i'm", 'fine', 'she', 'said', 'a', 'check-up']);
  });

  it('drops tokens that are only punctuation', () => {
    expect(sentenceWords('Yes — now')).toEqual(['yes', 'now']);
  });
});

describe('matchesSlots', () => {
  it('accepts a sentence whose initials match', () => {
    expect(matchesSlots('I want to go home.', slots('iwtgh'))).toBe(true);
  });

  it('rejects the wrong word count', () => {
    expect(matchesSlots('I want to go home now', slots('iwtgh'))).toBe(false);
    expect(matchesSlots('I want to go', slots('iwtgh'))).toBe(false);
  });

  it('rejects a wrong initial', () => {
    expect(matchesSlots('I want to see home', slots('iwtgh'))).toBe(false);
  });

  it('counts a contraction as one word starting with its first letter', () => {
    expect(matchesSlots("I'm feeling much better", slots('ifmb'))).toBe(true);
  });

  it('requires spelled words to match exactly, ignoring apostrophes and case', () => {
    expect(matchesSlots('I want to go Home now', slots('iwtg home n'))).toBe(true);
    expect(matchesSlots('I want to go house now', slots('iwtg home n'))).toBe(false);
    expect(matchesSlots("I don't know", slots('i dont k'))).toBe(true);
  });

  it('never matches empty slots', () => {
    expect(matchesSlots('Hello', [])).toBe(false);
  });
});

describe('checkCandidates', () => {
  it('splits valid from rejected and drops blanks and duplicates', () => {
    const result = checkCandidates(
      ['I want to go home', 'i want to go home!', '', 'I would like to go home', 'I wish to go home'],
      slots('iwtgh'),
    );
    expect(result.valid).toEqual(['I want to go home', 'I wish to go home']);
    expect(result.rejected).toEqual(['I would like to go home']);
  });
});

describe('wordDifferences', () => {
  it('counts differing word positions', () => {
    expect(wordDifferences('Tell Maria I said hi', 'Tell Maria I said hello.')).toBe(1);
    expect(wordDifferences('Please call my doctor', 'Please call my daughter')).toBe(1);
    expect(wordDifferences("I'm home", 'Im home')).toBe(0);
  });

  it('is Infinity when the lengths differ', () => {
    expect(wordDifferences('I want to go home', 'I want home')).toBe(Infinity);
  });
});

describe('normalizeSentence and initialsOf', () => {
  it('normalizes for comparison', () => {
    expect(normalizeSentence("  I'm  HOME. ")).toBe('im home');
  });

  it('derives initials from a sentence', () => {
    expect(initialsOf("I'm going to bed, goodnight!")).toBe('igtbg');
  });
});
