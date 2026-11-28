/**
 * Small localStorage helpers. Storage can be missing or throw (private windows, blocked site data),
 * so every read falls back and every write is best-effort.
 */
export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Best-effort: the app keeps working in memory.
  }
}
