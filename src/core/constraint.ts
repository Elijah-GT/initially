import type { Slot } from './abbrev';

const TAIL = "[a-z'-]*";
const escape = (ch: string) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const letterClass = (ch: string) => (/[a-z]/.test(ch) ? `[${ch.toUpperCase()}${ch}]` : escape(ch));

/** Regex source for one word slot: the right first letter, or the spelled word in either case. */
export function wordPattern(slot: Slot): string {
  return slot.kind === 'initial' ? letterClass(slot.letter) + TAIL : [...slot.word].map(letterClass).join('');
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
export function patternSchema(slots: Slot[]): object {
  return {
    type: 'object',
    properties: {
      sentences: { type: 'array', items: { type: 'string', pattern: `^${sentencePattern(slots)}$` } },
    },
    required: ['sentences'],
  };
}
