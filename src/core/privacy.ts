/**
 * Code-side privacy guard for what goes to the cloud. The "About me" profile is the user's most
 * private text, so the specific details in it (names, numbers, acronyms such as a diagnosis) are
 * treated as private terms: they never leave the device in condensed mode, whatever the on-device
 * model writes. This check is deterministic, so it doesn't depend on Nano following instructions.
 */

const NOT_PRIVATE = new Set(['i', "i'm", "i've", "i'd", "i'll"]);

/**
 * Private terms in a profile: capitalized words that don't start a sentence (names, places),
 * all-caps words of two or more letters anywhere (acronyms such as ALS), and numbers.
 */
export function privateTerms(profile: string): string[] {
  const terms = new Set<string>();
  for (const sentence of profile.split(/(?<=[.!?])\s+/)) {
    const words = sentence.split(/\s+/).map((w) => w.replace(/[’]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, ''));
    words.forEach((word, i) => {
      if (!word || NOT_PRIVATE.has(word.toLowerCase())) return;
      const bare = word.replace(/'s$/, '');
      if (/^\d+$/.test(bare)) terms.add(bare);
      else if (/^\p{Lu}{2,}$/u.test(bare)) terms.add(bare);
      else if (i > 0 && /^\p{Lu}/u.test(bare)) terms.add(bare);
    });
  }
  return [...terms];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termPattern = (terms: string[]) =>
  terms.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'giu') : null;

/** Replaces every private term (whole word, any case) with "[private]" and counts the replacements. */
export function scrub(text: string, terms: string[]): { text: string; removed: number } {
  const pattern = termPattern(terms);
  if (!pattern) return { text, removed: 0 };
  let removed = 0;
  const out = text.replace(pattern, () => {
    removed++;
    return '[private]';
  });
  return { text: out, removed };
}

/** How many private terms appear in a text (used to measure what each mode sends). */
export function countTerms(text: string, terms: string[]): number {
  const pattern = termPattern(terms);
  return pattern ? (text.match(pattern) ?? []).length : 0;
}
