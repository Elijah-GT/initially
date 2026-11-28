/** Shape of Chrome's built-in Prompt API global, read defensively because it may be absent. */
type ChromeLanguageModel = {
  availability: (options?: unknown) => Promise<string>;
};

/**
 * Asks Chrome directly whether its on-device model can run here.
 * Returns 'no-api' when the Prompt API is missing (flag off, not desktop Chrome, or not a secure origin).
 */
export async function chromeModelAvailability(): Promise<string> {
  const lm = (globalThis as { LanguageModel?: ChromeLanguageModel }).LanguageModel;
  if (!lm) return 'no-api';
  try {
    return await lm.availability({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
  } catch (err) {
    return `error: ${err instanceof Error ? err.message : String(err)}`;
  }
}
