/**
 * The safeguard path: Gemini Nano through Chrome's Prompt API directly. Normal calls go through
 * Firebase AI Logic (see onDevice.ts); the SDK cannot cancel an on-device call, so after one runs
 * away, calls come here, where each has a real abort and its session is always destroyed.
 */

type Session = {
  prompt: (input: string, options?: { responseConstraint?: unknown; signal?: AbortSignal }) => Promise<string>;
  destroy: () => void;
};
type LanguageModelApi = {
  create: (options: Record<string, unknown>) => Promise<Session>;
};

const IO = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

function api(): LanguageModelApi {
  const lm = (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;
  if (!lm) throw new Error('The on-device model is not available in this browser');
  return lm;
}

/** One prompt in a fresh session, cancelled for real after `timeoutMs`. */
export async function promptNano(system: string, prompt: string, responseConstraint: unknown, timeoutMs: number): Promise<string> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  let session: Session | null = null;
  try {
    session = await api().create({ ...IO, initialPrompts: [{ role: 'system', content: system }], signal: abort.signal });
    return await session.prompt(prompt, { responseConstraint, signal: abort.signal });
  } catch (err) {
    if (abort.signal.aborted) throw new Error(`on-device model took longer than ${timeoutMs / 1000} s`);
    throw err;
  } finally {
    clearTimeout(timer);
    session?.destroy();
  }
}
