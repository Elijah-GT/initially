import { describe, expect, it } from 'vitest';
import { parseAbbreviation } from './abbrev';
import { linesRegex, patternSchema, sentencePattern } from './constraint';
import { SAMPLES } from '../probe/samples';

const full = (input: string) => new RegExp(`^${sentencePattern(parseAbbreviation(input))}$`);

describe('sentencePattern', () => {
  it('accepts fitting sentences and rejects others', () => {
    expect(full('iwtgh').test('I want to go home.')).toBe(true);
    expect(full('iwtgh').test('I would like to go home')).toBe(false);
    expect(full('iwtgh').test('I want to see home')).toBe(false);
  });

  it('handles spelled words, names, contractions and commas', () => {
    expect(full('t maria ish').test('Tell Maria I said hello')).toBe(true);
    expect(full('ifmb').test("I'm feeling much better")).toBe(true);
    expect(full('ymbh').test('Yes, my back hurts!')).toBe(true);
  });

  it('rejects mixed-case spelled words', () => {
    expect(full('cw watch it').test('Can we Watch it together')).toBe(true);
    expect(full('cw watch it').test('Can we WaTch it together')).toBe(false);
  });

  it('bounds the number and length of sentences in the JSON schema', () => {
    const schema = patternSchema(parseAbbreviation('ily'), 3) as {
      properties: { sentences: { maxItems: number; minItems: number; items: { maxLength: number } } };
    };
    expect(schema.properties.sentences).toMatchObject({ minItems: 1, maxItems: 3, items: { maxLength: 120 } });
  });

  it('accepts every Phase 0 target', () => {
    for (const s of SAMPLES) expect(full(s.typed).test(s.target), s.target).toBe(true);
  });
});

describe('linesRegex', () => {
  it('matches exactly the requested number of lines', () => {
    const re = new RegExp(`^${linesRegex(parseAbbreviation('ily'), 3).source}$`);
    expect(re.test('I love you\nI like yours\nI loved yesterday')).toBe(true);
    expect(re.test('I love you\nI like yours')).toBe(false);
  });
});
