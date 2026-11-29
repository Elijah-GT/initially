import type { Candidate, PrivacyMode, Source } from '../core/router';
import { normalizeSentence, wordDifferences } from '../core/verify';

export type EvalInput = 'keyword' | 'initials';
/** What context the cloud gets: the profile and history ('full', the default) or Nano's brief ('condensed'). */
export type RunSpec = { id: string; label: string; mode: PrivacyMode; input: EvalInput; context?: 'full' | 'condensed' };

export const RUNS: RunSpec[] = [
  { id: 'private-keyword', label: 'Private · initials + one word', mode: 'private', input: 'keyword' },
  { id: 'private-initials', label: 'Private · initials only', mode: 'private', input: 'initials' },
  { id: 'hybrid-initials', label: 'Hybrid · initials only', mode: 'hybrid', input: 'initials' },
  { id: 'hybrid-keyword', label: 'Hybrid · initials + one word', mode: 'hybrid', input: 'keyword' },
  { id: 'hybrid-keyword-condensed', label: 'Hybrid · initials + one word · condensed', mode: 'hybrid', input: 'keyword', context: 'condensed' },
  { id: 'hybrid-initials-condensed', label: 'Hybrid · initials only · condensed', mode: 'hybrid', input: 'initials', context: 'condensed' },
];

export type ItemResult = {
  id: string;
  typed: string;
  target: string;
  repeat: boolean;
  candidates: Candidate[];
  /** Milliseconds from the start of the item until each candidate appeared, parallel to `candidates`. */
  arrivals: number[];
  /** Index of the exact match, or -1. */
  hitIndex: number;
  /** Index of the first candidate at most one word off, or -1. */
  nearIndex: number;
  /** Cloud judge's pick: index, null for "none means the same", undefined when not judged. */
  judgedIndex?: number | null;
  /** A person's override of success: true or false; undefined when not set. */
  manual?: boolean;
  cloudCalls: number;
  /** Private terms from the profile (names, ages, acronyms) in the context sent to the cloud, over all calls. */
  privateTermsSent?: number;
  /** Characters of context (profile, history, brief, last line) sent to the cloud, over all calls. */
  contextCharsSent?: number;
  /** Condensed runs: how long Nano took to write the brief (done before typing in the app, so not in latency). */
  briefMs?: number;
  cloudReason: string | null;
  totalMs: number;
  notes: string[];
};

export type RunResult = { spec: RunSpec; startedAt: number; finishedAt?: number; config: Record<string, unknown>; items: ItemResult[] };

export function findHit(candidates: Candidate[], target: string): number {
  const key = normalizeSentence(target);
  return candidates.findIndex((c) => normalizeSentence(c.text) === key);
}

export function findNear(candidates: Candidate[], target: string): number {
  return candidates.findIndex((c) => wordDifferences(c.text, target) <= 1);
}

/**
 * The candidate that counts as success, or -1. Order of authority: a person's override, an exact
 * match, then the cloud judge's "means the same" pick.
 */
export function successIndex(r: ItemResult): number {
  if (r.manual === false) return -1;
  const auto = r.hitIndex >= 0 ? r.hitIndex : (r.judgedIndex ?? -1);
  if (r.manual === true) return auto >= 0 ? auto : r.nearIndex >= 0 ? r.nearIndex : r.candidates.length ? 0 : -1;
  return auto;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

export type RunSummary = {
  run: string;
  n: number;
  unique: number;
  exact: number;
  top1: number;
  near: number;
  success: number;
  successPct: number;
  uniqueSuccessPct: number;
  repeatSuccessPct: number;
  bySource: Record<Source, number>;
  /** Share of successes that came from this device (saved phrases or Nano). */
  localSharePct: number;
  itemsUsingCloud: number;
  cloudCalls: number;
  /** Totals over the run, or null for runs recorded before these were measured. */
  privateTermsSent: number | null;
  contextCharsSent: number | null;
  medianBriefMs: number | null;
  judged: number;
  medianFirstMs: number | null;
  medianSuccessMs: number | null;
  /** Keystrokes saved over the whole set, counting each miss as typing the sentence in full. */
  keystrokesSavedPct: number;
  /** Keystrokes saved on the items that worked. */
  keystrokesSavedWhenFoundPct: number;
};

export function summarize(run: RunResult): RunSummary {
  const items = run.items;
  const bySource: Record<Source, number> = { saved: 0, 'on-device': 0, cloud: 0 };
  let success = 0;
  let uniqueOk = 0;
  let repeatOk = 0;
  let keys = 0;
  let full = 0;
  let foundKeys = 0;
  let foundFull = 0;
  const successMs: number[] = [];

  for (const r of items) {
    const at = successIndex(r);
    const len = r.target.length;
    full += len;
    if (at >= 0) {
      success++;
      if (r.repeat) repeatOk++;
      else uniqueOk++;
      bySource[r.candidates[at].source]++;
      successMs.push(r.arrivals[at]);
      keys += r.typed.length + 1;
      foundKeys += r.typed.length + 1;
      foundFull += len;
    } else {
      keys += r.typed.length + len;
    }
  }

  const repeats = items.filter((r) => r.repeat).length;
  return {
    run: run.spec.label,
    n: items.length,
    unique: items.length - repeats,
    exact: items.filter((r) => r.hitIndex >= 0).length,
    top1: items.filter((r) => r.hitIndex === 0).length,
    near: items.filter((r) => r.nearIndex >= 0).length,
    success,
    successPct: pct(success, items.length),
    uniqueSuccessPct: pct(uniqueOk, items.length - repeats),
    repeatSuccessPct: pct(repeatOk, repeats),
    bySource,
    localSharePct: pct(bySource.saved + bySource['on-device'], success),
    itemsUsingCloud: items.filter((r) => r.cloudCalls > 0).length,
    cloudCalls: items.reduce((n, r) => n + r.cloudCalls, 0),
    privateTermsSent: items.some((r) => r.privateTermsSent !== undefined) ? items.reduce((n, r) => n + (r.privateTermsSent ?? 0), 0) : null,
    contextCharsSent: items.some((r) => r.contextCharsSent !== undefined) ? items.reduce((n, r) => n + (r.contextCharsSent ?? 0), 0) : null,
    medianBriefMs: median(items.map((r) => r.briefMs).filter((v): v is number => v !== undefined)),
    judged: items.filter((r) => r.judgedIndex !== undefined).length,
    medianFirstMs: median(items.map((r) => r.arrivals[0]).filter((v): v is number => v !== undefined)),
    medianSuccessMs: median(successMs),
    keystrokesSavedPct: full ? Math.round((1 - keys / full) * 1000) / 10 : 0,
    keystrokesSavedWhenFoundPct: foundFull ? Math.round((1 - foundKeys / foundFull) * 1000) / 10 : 0,
  };
}
