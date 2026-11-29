import { parseAbbreviation } from '../core/abbrev';
import { route, CLOUD_REASON_TEXT, type CloudPolicy, type RouteDeps } from '../core/router';
import type { EvalItem } from './dataset';
import { findHit, findNear, type ItemResult, type RunSpec } from './metrics';

export type RunSettings = { policy: CloudPolicy; count: number; nanoReady: boolean };

/**
 * Runs one test item through the same router the app uses, recording when each candidate appeared
 * and how many cloud calls it took. The sources are injected, so this runs with fakes in tests.
 */
export async function runItem(item: EvalItem, spec: RunSpec, settings: RunSettings, deps: RouteDeps): Promise<ItemResult> {
  const typed = spec.input === 'keyword' ? item.typedKeyword : item.typedInitials;
  const started = performance.now();
  const arrivals: number[] = [];
  let cloudCalls = 0;
  const counted: RouteDeps = {
    ...deps,
    cloud: (slots, avoid, reason) => {
      cloudCalls++;
      return deps.cloud(slots, avoid, reason);
    },
  };

  const final = await route(
    { slots: parseAbbreviation(typed), mode: spec.mode, policy: settings.policy, count: settings.count, nanoReady: settings.nanoReady },
    counted,
    (state) => {
      const now = Math.round(performance.now() - started);
      while (arrivals.length < state.candidates.length) arrivals.push(now);
    },
  );

  return {
    id: item.id,
    typed,
    target: item.target,
    repeat: item.repeat,
    candidates: final.candidates,
    arrivals,
    hitIndex: findHit(final.candidates, item.target),
    nearIndex: findNear(final.candidates, item.target),
    cloudCalls,
    cloudReason: final.cloudReason ? CLOUD_REASON_TEXT[final.cloudReason] : null,
    totalMs: Math.round(performance.now() - started),
    notes: final.notes,
  };
}
