import { privateTerms, scrub } from '../core/privacy';
import { CALL_TIMEOUT_MS } from './expand';
import { promptNano } from './nano';
import { CONDENSE_SYSTEM, condensePrompt } from './prompts';

/** What Nano kept on the device and what it hands to the cloud instead. */
export type Condensed = {
  /** The brief the cloud gets, already scrubbed of private terms. */
  brief: string;
  /** Private terms the code check removed from Nano's brief (Nano was told to leave them out). */
  removedFromBrief: number;
  /** Characters of profile and earlier conversation that stayed on the device. */
  keptChars: number;
  ms: number;
};

const SCHEMA = {
  type: 'object',
  properties: { brief: { type: 'string', maxLength: 400 } },
  required: ['brief'],
};

/**
 * On-device: turns the profile and the conversation so far into a short brief for the cloud,
 * so the cloud never sees the profile or earlier lines. Runs as soon as the conversation changes,
 * before the user starts typing, so it adds no wait when they pick a sentence.
 */
export async function condenseContext(profile: string, history: string[]): Promise<Condensed> {
  const started = performance.now();
  const raw = await promptNano(CONDENSE_SYSTEM, condensePrompt(profile, history), SCHEMA, CALL_TIMEOUT_MS);
  const text = String((JSON.parse(raw) as { brief?: unknown }).brief ?? '').trim();
  const { text: brief, removed } = scrub(text, privateTerms(profile));
  return {
    brief,
    removedFromBrief: removed,
    keptChars: profile.length + history.join('\n').length,
    ms: Math.round(performance.now() - started),
  };
}

/** Caches one condense call per (profile, history), so each conversation state is condensed once. */
export function condenseCache() {
  let key = '';
  let pending: Promise<Condensed | null> | null = null;
  return (profile: string, history: string[]): Promise<Condensed | null> => {
    const next = JSON.stringify([profile, history]);
    if (next !== key || !pending) {
      key = next;
      pending = condenseContext(profile, history).catch(() => null);
    }
    return pending;
  };
}
