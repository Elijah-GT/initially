/**
 * Pulls candidate sentences out of a model reply. Accepts {"sentences": [...]}, a bare JSON array,
 * JSON wrapped in a code fence or prose, or, as a last resort, one sentence per line.
 */
export function parseCandidates(reply: string, key = 'sentences'): string[] {
  const text = reply
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  for (const attempt of jsonAttempts(text)) {
    const list = listFrom(attempt, key);
    if (list) return list;
  }

  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '')
        .replace(/^["']|["'],?$/g, '')
        .trim(),
    )
    .filter(Boolean);
}

/** Yields the reply parsed as JSON, then the outermost {...} or [...] span inside it, when either parses. */
function* jsonAttempts(text: string): Generator<unknown> {
  const forms = [text];
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (start >= 0 && end > start && (start > 0 || end < text.length - 1)) forms.push(text.slice(start, end + 1));
  for (const form of forms) {
    try {
      yield JSON.parse(form) as unknown;
    } catch {
      // not JSON; try the next form
    }
  }
}

function listFrom(parsed: unknown, key: string): string[] | null {
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)[key]
      : undefined;
  if (!Array.isArray(list)) return null;
  return list
    .filter((x): x is string => typeof x === 'string')
    .map((s) => s.trim())
    .filter(Boolean);
}
