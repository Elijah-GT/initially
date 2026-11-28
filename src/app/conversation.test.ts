import { describe, expect, it } from 'vitest';
import { appendCapped, promptContext, type Turn } from './conversation';

describe('promptContext', () => {
  const turns: Turn[] = [
    { who: 'them', text: 'Morning, Sam.' },
    { who: 'me', text: 'Morning.' },
    { who: 'them', text: 'Do you need anything?' },
  ];

  it('uses the other person\'s last line as what they just said', () => {
    expect(promptContext(turns, 6)).toEqual({ partnerSaid: 'Do you need anything?', history: ['Them: Morning, Sam.', 'Me: Morning.'] });
  });

  it('has no partner line when the user spoke last', () => {
    const mine = [...turns, { who: 'me' as const, text: 'Water please' }];
    expect(promptContext(mine, 2)).toEqual({ partnerSaid: '', history: ['Them: Do you need anything?', 'Me: Water please'] });
  });

  it('keeps only the most recent turns and handles an empty conversation', () => {
    expect(promptContext(turns, 1).history).toEqual(['Me: Morning.']);
    expect(promptContext(turns, 0).history).toEqual([]);
    expect(promptContext([], 6)).toEqual({ partnerSaid: '', history: [] });
  });
});

describe('appendCapped', () => {
  it('puts the newest first and drops the oldest past the cap', () => {
    expect(appendCapped([2, 1], 3, 2)).toEqual([3, 2]);
  });
});
