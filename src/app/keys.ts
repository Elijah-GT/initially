/** On-screen keys. Letters type into the abbreviation; the rest edit it. */
export type ScreenKey = { kind: 'char'; char: string } | { kind: 'space' } | { kind: 'back' } | { kind: 'clear' };

export const KEY_ROWS: string[][] = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', "'"],
];

/** What the typed text becomes after an on-screen key, matching the physical keyboard. */
export function applyKey(typed: string, key: ScreenKey): string {
  switch (key.kind) {
    case 'char':
      return typed + key.char;
    case 'space':
      return typed + ' ';
    case 'back':
      return typed.slice(0, -1);
    case 'clear':
      return '';
  }
}

/** Dwell choices in milliseconds; 0 turns dwell off. */
export const DWELL_CHOICES = [0, 600, 1000, 1500, 2000] as const;

export const TEXT_SIZES = [
  { id: 'normal', label: 'Normal', zoom: 1 },
  { id: 'large', label: 'Large', zoom: 1.2 },
  { id: 'xlarge', label: 'Extra large', zoom: 1.45 },
] as const;
export type TextSize = (typeof TEXT_SIZES)[number]['id'];
