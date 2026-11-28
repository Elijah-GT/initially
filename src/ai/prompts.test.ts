import { describe, expect, it } from 'vitest';
import { parseAbbreviation } from '../core/abbrev';
import { matchesSlots } from '../core/verify';
import { FEW_SHOT_EXAMPLES, expansionPrompt, fewShotMessages, replyPrompt } from './prompts';

describe('few-shot examples', () => {
  it('only teach sentences that fit their own abbreviation', () => {
    for (const ex of FEW_SHOT_EXAMPLES) {
      const slots = parseAbbreviation(ex.typed);
      for (const sentence of ex.sentences) expect(matchesSlots(sentence, slots), `${ex.typed}: ${sentence}`).toBe(true);
    }
  });

  it('alternate user and assistant turns', () => {
    expect(fewShotMessages().map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user', 'assistant']);
  });
});

describe('expansionPrompt', () => {
  it('spells out one rule per word, including spelled words', () => {
    const prompt = expansionPrompt(parseAbbreviation('iwtg home'), 'Ready to leave?');
    expect(prompt).toContain('The other person just said: "Ready to leave?"');
    expect(prompt).toContain('exactly 5 words');
    expect(prompt).toContain('Word 1 starts with "i"');
    expect(prompt).toContain('Word 5 is "home"');
  });

  it('puts the profile and earlier turns before the request', () => {
    const prompt = expansionPrompt(parseAbbreviation('ily'), 'Bye', 5, 'json', {
      profile: 'I am Sam.',
      history: ['Them: Hi', 'Me: Hello'],
    });
    expect(prompt.indexOf('About the person typing: I am Sam.')).toBe(0);
    expect(prompt).toContain('Earlier in this conversation:\nThem: Hi\nMe: Hello');
    expect(prompt.indexOf('Earlier')).toBeLessThan(prompt.indexOf('The other person just said'));
  });

  it('does not claim silence when there is earlier conversation', () => {
    const prompt = expansionPrompt(parseAbbreviation('ily'), '', 5, 'json', { history: ['Them: Hi'] });
    expect(prompt).not.toContain('Nobody has spoken yet');
    expect(prompt).toContain('Now the person typing speaks next.');
  });

  it('builds a reply prompt with context and no initials', () => {
    const prompt = replyPrompt('Are you cold?', 5, { profile: 'I am Sam.', history: ['Them: Hi'] });
    expect(prompt).toContain('About the person typing: I am Sam.');
    expect(prompt).toContain('The other person just said: "Are you cold?"');
    expect(prompt).not.toContain('starts with');
  });

  it('says when nobody has spoken yet', () => {
    expect(expansionPrompt(parseAbbreviation('ily'), '  ')).toContain('Nobody has spoken yet');
  });

  it('lists turned-down sentences only when there are some', () => {
    const slots = parseAbbreviation('iwtgh');
    expect(expansionPrompt(slots, '', 5, 'json', { avoid: ['I want to go home', 'I wish to go home'] })).toContain(
      'They did not mean any of these: "I want to go home"; "I wish to go home".',
    );
    expect(expansionPrompt(slots, '', 5, 'json', { avoid: [] })).not.toContain('did not mean');
  });
});
