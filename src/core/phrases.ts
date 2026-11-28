import type { Slot } from './abbrev';
import { matchesSlots, normalizeSentence, sentenceWords } from './verify';

/** A sentence the user has spoken or saved. Matched by code alone: no AI, instant, never leaves the device. */
export type Phrase = { text: string; uses: number; lastUsed: number };

const bare = (w: string) => w.replace(/'/g, '');

/**
 * True when the sentence's first words fit the slots, so typing can stop early.
 * The last slot, if spelled, may be a word still being typed ("ho" fits "home").
 */
export function fitsPrefix(sentence: string, slots: Slot[]): boolean {
  if (slots.length === 0) return false;
  const words = sentenceWords(sentence);
  if (words.length < slots.length) return false;
  return slots.every((slot, i) => {
    const word = words[i];
    if (slot.kind === 'initial') return word.startsWith(slot.letter);
    return i === slots.length - 1 ? bare(word).startsWith(bare(slot.word)) : bare(word) === bare(slot.word);
  });
}

const byUse = (a: Phrase, b: Phrase) => b.uses - a.uses || b.lastUsed - a.lastUsed;

/** Phrases that fit the slots exactly, then ones the slots begin, each group most used first. */
export function findPhrases(phrases: Phrase[], slots: Slot[], limit = 2): string[] {
  const exact = phrases.filter((p) => matchesSlots(p.text, slots)).sort(byUse);
  const prefix = phrases.filter((p) => !matchesSlots(p.text, slots) && fitsPrefix(p.text, slots)).sort(byUse);
  return [...exact, ...prefix].slice(0, limit).map((p) => p.text);
}

/** Adds a spoken sentence, or bumps its count if already saved. Returns a new list. */
export function recordPhrase(phrases: Phrase[], text: string, now: number): Phrase[] {
  const clean = text.trim();
  const key = normalizeSentence(clean);
  if (!key) return phrases;
  const found = phrases.find((p) => normalizeSentence(p.text) === key);
  if (found) return phrases.map((p) => (p === found ? { ...p, uses: p.uses + 1, lastUsed: now } : p));
  return [...phrases, { text: clean, uses: 1, lastUsed: now }];
}

/**
 * Combines two phrase lists (this device and the synced copy). Same sentence: the higher use count
 * and the later use win.
 */
export function mergePhrases(a: Phrase[], b: Phrase[]): Phrase[] {
  const byKey = new Map<string, Phrase>();
  for (const p of [...a, ...b]) {
    const key = normalizeSentence(p.text);
    if (!key) continue;
    const prev = byKey.get(key);
    byKey.set(key, prev ? { text: prev.text, uses: Math.max(prev.uses, p.uses), lastUsed: Math.max(prev.lastUsed, p.lastUsed) } : p);
  }
  return [...byKey.values()];
}

/** Stable document ID for a sentence: FNV-1a over its normal form, so the same sentence always maps to one document. */
export function phraseId(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (const ch of normalizeSentence(text)) {
    const c = ch.codePointAt(0) ?? 0;
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return `p${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function removePhrase(phrases: Phrase[], text: string): Phrase[] {
  return phrases.filter((p) => p.text !== text);
}

/** A few everyday phrases so memory is useful from the first minute. Zero uses, so anything spoken ranks above them. */
export const STARTER_PHRASES: Phrase[] = [
  'Yes please',
  'No thank you',
  'I need help',
  'Please wait, I am typing',
  'I am tired',
  'Thank you so much',
  'I love you',
  'Can you call the nurse',
].map((text) => ({ text, uses: 0, lastUsed: 0 }));
