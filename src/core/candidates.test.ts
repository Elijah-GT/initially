import { describe, expect, it } from 'vitest';
import { parseCandidates } from './candidates';

describe('parseCandidates', () => {
  it('reads the expected JSON object', () => {
    expect(parseCandidates('{"sentences": ["I want to go home", " I wish to go home "]}')).toEqual([
      'I want to go home',
      'I wish to go home',
    ]);
  });

  it('reads a bare JSON array', () => {
    expect(parseCandidates('["Yes please", "Yes politely"]')).toEqual(['Yes please', 'Yes politely']);
  });

  it('reads JSON inside a code fence', () => {
    expect(parseCandidates('```json\n{"sentences": ["Thank you"]}\n```')).toEqual(['Thank you']);
  });

  it('reads JSON surrounded by prose', () => {
    expect(parseCandidates('Here you go: {"sentences": ["Thank you"]} Hope that helps.')).toEqual(['Thank you']);
  });

  it('reads another key when asked', () => {
    expect(parseCandidates('{"trials": ["a"]}', 'trials')).toEqual(['a']);
  });

  it('falls back to one sentence per line, stripping numbering and quotes', () => {
    expect(parseCandidates('1. "I want to go home"\n2) I wish to go home\n- I want to get home')).toEqual([
      'I want to go home',
      'I wish to go home',
      'I want to get home',
    ]);
  });

  it('skips non-string entries', () => {
    expect(parseCandidates('{"sentences": ["ok", 3, null]}')).toEqual(['ok']);
  });
});
