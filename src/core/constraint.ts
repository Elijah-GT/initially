import type { Slot } from './abbrev';

/**
 * The rest of a word after its first letter. A bounded tail ({0,15}) made Chrome's constrained
 * decoding about twice as slow, so runaway output is bounded by maxLength in the schema instead,
 * with a cancellable timeout as the backstop (see ai/nano.ts).
 */
const TAIL = "[a-z'-]*";
const escape = (ch: string) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const letterClass = (ch: string) => (/[a-z]/.test(ch) ? `[${ch.toUpperCase()}${ch}]` : escape(ch));

/**
 * Regex source for one word slot: the right first letter, or the spelled word with only its first
 * letter in either case ("Watch" or "watch", never "WaTch").
 */
export function wordPattern(slot: Slot): string {
  if (slot.kind === 'initial') return letterClass(slot.letter) + TAIL;
  const [first, ...rest] = [...slot.word];
  return letterClass(first) + rest.map(escape).join('');
}

/** Regex source for a whole sentence that fits the slots, allowing commas and closing punctuation. */
export function sentencePattern(slots: Slot[]): string {
  return slots.map(wordPattern).join(',? ') + '[.!?]?';
}

/** Constrains raw output to exactly `count` fitting sentences, one per line. */
export function linesRegex(slots: Slot[], count = 5): RegExp {
  const s = sentencePattern(slots);
  return new RegExp(`(?:${s}\\n){${count - 1}}${s}`);
}

/** JSON Schema whose sentence strings must match the slots (relies on the decoder honouring "pattern"). */
export function patternSchema(slots: Slot[], count = 5): object {
  return {
    type: 'object',
    properties: {
      // Bounded list: without maxItems the decoder may keep adding sentences.
      sentences: {
        type: 'array',
        minItems: 1,
        maxItems: count,
        items: { type: 'string', maxLength: 120, pattern: `^${sentencePattern(slots)}$` },
      },
    },
    required: ['sentences'],
  };
}
