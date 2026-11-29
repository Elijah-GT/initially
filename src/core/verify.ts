import type { Slot } from './abbrev';

/**
 * Lowercased words of a sentence with surrounding punctuation removed.
 * Apostrophes and hyphens inside a word are kept, so "I'm" and "check-up" stay one word each.
 */
export function sentenceWords(sentence: string): string[] {
  return sentence
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
    .filter((w) => w.length > 0);
}

const bare = (word: string) => word.replace(/'/g, '');

/** True when the sentence has one word per slot and each word fits its slot. */
export function matchesSlots(sentence: string, slots: Slot[]): boolean {
  if (slots.length === 0) return false;
  const words = sentenceWords(sentence);
  if (words.length !== slots.length) return false;
  return slots.every((slot, i) => {
    const word = words[i];
    return slot.kind === 'initial' ? word.startsWith(slot.letter) : bare(word) === bare(slot.word);
  });
}

/** Comparison form: lowercase words without punctuation or apostrophes. */
export function normalizeSentence(sentence: string): string {
  return sentenceWords(sentence).map(bare).join(' ');
}

export type CheckedCandidates = { valid: string[]; rejected: string[] };

/** Splits candidates into those that fit the slots and those that don't, dropping blanks and duplicates. */
export function checkCandidates(candidates: string[], slots: Slot[]): CheckedCandidates {
  const seen = new Set<string>();
  const valid: string[] = [];
  const rejected: string[] = [];
  for (const raw of candidates) {
    const text = raw.trim();
    const key = normalizeSentence(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    (matchesSlots(text, slots) ? valid : rejected).push(text);
  }
  return { valid, rejected };
}

/** Number of word positions where two sentences differ, or Infinity when their word counts differ. */
export function wordDifferences(a: string, b: string): number {
  const x = sentenceWords(a).map(bare);
  const y = sentenceWords(b).map(bare);
  if (x.length !== y.length) return Infinity;
  return x.reduce((n, word, i) => n + (word === y[i] ? 0 : 1), 0);
}

/**
 * How well a sentence fits the slots: one point per word in the right position that fits its slot,
 * minus half a point per word too many or too few. A perfect fit scores slots.length.
 */
export function fitScore(sentence: string, slots: Slot[]): number {
  const words = sentenceWords(sentence);
  const matched = slots.filter((slot, i) => {
    const word = words[i];
    if (!word) return false;
    return slot.kind === 'initial' ? word.startsWith(slot.letter) : bare(word) === bare(slot.word);
  }).length;
  return matched - Math.abs(words.length - slots.length) / 2;
}

/**
 * Orders free-form suggestions by fit, best first, dropping repeats and any that fit fewer than
 * half the slots or leave out a spelled word. Used for on-device suggestions, which are written
 * freely (they read far more naturally that way) rather than forced letter by letter.
 */
export function rankByFit(candidates: string[], slots: Slot[]): string[] {
  const seen = new Set<string>();
  const spelled = slots.filter((s) => s.kind === 'word').map((s) => bare(s.word));
  return candidates
    .map((text, order) => ({ text: text.trim(), order, score: fitScore(text, slots) }))
    .filter(({ text, score }) => {
      const key = normalizeSentence(text);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      const words = sentenceWords(text).map(bare);
      return score >= slots.length / 2 && spelled.every((w) => words.includes(w));
    })
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((c) => c.text);
}

/** Initials-only abbreviation of a sentence: "I want to go home" -> "iwtgh". */
export function initialsOf(sentence: string): string {
  return sentenceWords(sentence)
    .map((w) => w[0])
    .join('');
}
