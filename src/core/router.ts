import type { Slot } from './abbrev';
import { checkCandidates, normalizeSentence } from './verify';

/**
 * The three-source router: phrase memory (no AI), then Nano on-device, then the cloud.
 * Pure decision logic plus one async orchestrator whose sources are injected, so the rules
 * (for example "Private mode never calls the cloud") are unit-tested without any model.
 */

export type PrivacyMode = 'private' | 'hybrid';
/** Remote Config `cloud_policy`. 'no_keyword': the cloud runs by itself when nothing is spelled out. 'on_request': only on "None of these" or a Nano failure. */
export type CloudPolicy = 'no_keyword' | 'on_request';
export type Source = 'saved' | 'on-device' | 'cloud';
export type CloudReason = 'no-keyword' | 'none-of-these' | 'nano-unavailable' | 'nano-error' | 'nano-empty';
export type NanoOutcome = 'ok' | 'error' | 'empty';

export const CLOUD_REASON_TEXT: Record<CloudReason, string> = {
  'no-keyword': 'no word spelled out',
  'none-of-these': 'you asked for more',
  'nano-unavailable': 'on-device model not available',
  'nano-error': 'on-device model failed',
  'nano-empty': 'on-device model found nothing',
};

export type Candidate = { text: string; source: Source; ms?: number; reason?: CloudReason };

export type RouteRequest = {
  slots: Slot[];
  mode: PrivacyMode;
  policy: CloudPolicy;
  /** Most candidates taken from each model. */
  count: number;
  nanoReady: boolean;
  /** Sentences the user turned down with "None of these". Non-empty means this is a retry. */
  rejected?: string[];
};

export type RouteDeps = {
  /** Saved phrases that fit (or complete) the slots, best first. Synchronous and local. */
  memory: (slots: Slot[]) => string[];
  onDevice: (slots: Slot[], avoid: string[]) => Promise<string[]>;
  cloud: (slots: Slot[], avoid: string[], reason: CloudReason) => Promise<string[]>;
};

export type RouteState = {
  candidates: Candidate[];
  /** Sources still working. */
  pending: Source[];
  notes: string[];
  cloudReason: CloudReason | null;
  done: boolean;
};

export const MAX_SAVED = 2;
export const MAX_SHOWN = 8;

const hasSpelledWord = (slots: Slot[]) => slots.some((s) => s.kind === 'word');

/**
 * Why the cloud should run, or null. Without `nano` it returns only reasons known before Nano
 * answers, so the cloud can start in parallel; with it, it adds Nano failures.
 */
export function cloudReason(req: RouteRequest, nano?: NanoOutcome): CloudReason | null {
  if (req.mode === 'private' || req.slots.length === 0) return null;
  if (req.rejected?.length) return 'none-of-these';
  if (!req.nanoReady) return 'nano-unavailable';
  if (req.policy === 'no_keyword' && !hasSpelledWord(req.slots)) return 'no-keyword';
  if (nano === 'error') return 'nano-error';
  if (nano === 'empty') return 'nano-empty';
  return null;
}

/** Whether Nano runs: whenever it's ready, except a Hybrid retry, which goes straight to the cloud. */
export function shouldRunNano(req: RouteRequest): boolean {
  if (!req.nanoReady || req.slots.length === 0) return false;
  return !(req.mode === 'hybrid' && req.rejected?.length);
}

/** Appends candidates in arrival order, so items never move under the user's gaze, dropping repeats and turned-down sentences. */
export function mergeCandidates(existing: Candidate[], incoming: Candidate[], rejected: string[] = []): Candidate[] {
  const seen = new Set([...existing.map((c) => c.text), ...rejected].map(normalizeSentence));
  const out = [...existing];
  for (const c of incoming) {
    const key = normalizeSentence(c.text);
    if (!key || seen.has(key) || out.length >= MAX_SHOWN) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Runs the sources for one abbreviation and reports each change through `onUpdate`.
 * Saved phrases appear at once; Nano and the cloud are appended as they answer.
 */
export async function route(req: RouteRequest, deps: RouteDeps, onUpdate: (s: RouteState) => void): Promise<RouteState> {
  const rejected = req.rejected ?? [];
  const runNano = shouldRunNano(req);
  const early = cloudReason(req);
  const state: RouteState = {
    candidates: [],
    pending: [...(runNano ? (['on-device'] as const) : []), ...(early ? (['cloud'] as const) : [])],
    notes: [],
    cloudReason: early,
    done: false,
  };
  const emit = () => onUpdate({ ...state, candidates: [...state.candidates], pending: [...state.pending], notes: [...state.notes] });
  const finish = (source: Source) => (state.pending = state.pending.filter((s) => s !== source));

  if (req.slots.length === 0) {
    state.done = true;
    emit();
    return state;
  }

  const saved = deps.memory(req.slots).slice(0, MAX_SAVED).map((text): Candidate => ({ text, source: 'saved' }));
  state.candidates = mergeCandidates([], saved, rejected);
  emit();

  const callCloud = async (reason: CloudReason) => {
    const started = performance.now();
    try {
      const raw = await deps.cloud(req.slots, rejected, reason);
      const ms = Math.round(performance.now() - started);
      const valid = checkCandidates(raw, req.slots).valid.slice(0, req.count);
      state.candidates = mergeCandidates(state.candidates, valid.map((text): Candidate => ({ text, source: 'cloud', ms, reason })), rejected);
      if (valid.length === 0) state.notes.push('The cloud found nothing that fits.');
    } catch (err) {
      state.notes.push(`Cloud failed: ${errorText(err)}`);
    }
    finish('cloud');
    emit();
  };

  const cloudTask = early ? callCloud(early) : null;

  let nano: NanoOutcome | undefined;
  if (runNano) {
    const started = performance.now();
    try {
      const raw = await deps.onDevice(req.slots, rejected);
      const ms = Math.round(performance.now() - started);
      const valid = checkCandidates(raw, req.slots).valid.slice(0, req.count);
      const before = state.candidates.length;
      state.candidates = mergeCandidates(state.candidates, valid.map((text): Candidate => ({ text, source: 'on-device', ms })), rejected);
      nano = state.candidates.length > before ? 'ok' : 'empty';
    } catch (err) {
      nano = 'error';
      state.notes.push(`On-device model failed: ${errorText(err)}`);
    }
    finish('on-device');
    emit();
  }

  if (cloudTask) {
    await cloudTask;
  } else if (nano) {
    // The SDK's PREFER_ON_DEVICE does not fall back when the on-device call throws, so escalation happens here.
    const late = cloudReason(req, nano);
    if (late) {
      state.cloudReason = late;
      state.pending.push('cloud');
      emit();
      await callCloud(late);
    }
  }

  if (req.mode === 'private' && state.candidates.length === 0) {
    state.notes.push(
      !req.nanoReady
        ? 'The on-device model is not available here, and Private mode never uses the cloud.'
        : hasSpelledWord(req.slots)
          ? 'Nothing local fits.'
          : 'Nothing local fits. Spell out one word to narrow it down.',
    );
  }
  state.done = true;
  emit();
  return state;
}

/** Share of keystrokes saved against typing the sentence in full; picking a candidate counts as one key. */
export function keystrokesSaved(typed: string, sentence: string): number {
  const full = sentence.trim().length;
  if (full === 0) return 0;
  return Math.max(0, 1 - (typed.length + 1) / full);
}
