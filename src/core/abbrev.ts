/**
 * The typed abbreviation, as a list of word slots.
 * An initial slot constrains the first letter of a word; a word slot is a word spelled out in full.
 */
export type Slot = { kind: 'initial'; letter: string } | { kind: 'word'; word: string };

/**
 * Parses what the user typed. Pieces separated by single spaces alternate between
 * runs of initials (even pieces) and spelled-out words (odd pieces):
 *
 *   "iwtgh"        -> i w t g h
 *   "iwtg home n"  -> i w t g [home] n
 *   " hi tm"       -> [hi] t m   (a leading space starts with a spelled word)
 *
 * Repeated spaces count as one, so a stray double space can't flip the meaning.
 */
export function parseAbbreviation(input: string): Slot[] {
  const pieces = input.toLowerCase().replace(/ {2,}/g, ' ').split(' ');
  const slots: Slot[] = [];
  pieces.forEach((piece, index) => {
    if (index % 2 === 0) {
      for (const ch of piece.replace(/[^a-z0-9]/g, '')) slots.push({ kind: 'initial', letter: ch });
    } else {
      const word = piece.replace(/[^a-z0-9'-]/g, '');
      if (word) slots.push({ kind: 'word', word });
    }
  });
  return slots;
}

/** Display form, e.g. "i w t g [home] n". */
export function formatSlots(slots: Slot[]): string {
  return slots.map((s) => (s.kind === 'initial' ? s.letter : `[${s.word}]`)).join(' ');
}
