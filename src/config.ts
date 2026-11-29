import { CLOUD_MODEL } from './ai/models';
import type { CloudPolicy } from './core/router';

/**
 * App settings that Remote Config will control in Phase 2. Until then these are the defaults,
 * and the names match the planned Remote Config keys.
 */
export type AppConfig = {
  cloud_model: string;
  candidate_count: number;
  history_turns: number;
  cloud_policy: CloudPolicy;
  /**
   * What context the cloud gets. 'condensed': a brief Gemini Nano writes on this device, with private
   * terms removed by code; the profile and earlier lines never leave. 'full': the profile and history.
   */
  cloud_context: CloudContext;
  prompt_version: string;
};

export type CloudContext = 'condensed' | 'full';

export const DEFAULT_CONFIG: AppConfig = {
  cloud_model: CLOUD_MODEL,
  candidate_count: 5,
  history_turns: 6,
  cloud_policy: 'always',
  cloud_context: 'full',
  prompt_version: 'v1',
};

const POLICIES: CloudPolicy[] = ['always', 'no_keyword', 'on_request'];
const CONTEXTS: CloudContext[] = ['condensed', 'full'];

function intInRange(raw: string | undefined, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

/**
 * Turns raw Remote Config strings into settings. Anything missing or out of range keeps its default,
 * so a bad console edit can't break the app.
 */
export function parseConfig(raw: Partial<Record<keyof AppConfig, string>>): AppConfig {
  const d = DEFAULT_CONFIG;
  const policy = raw.cloud_policy as CloudPolicy | undefined;
  const context = raw.cloud_context as CloudContext | undefined;
  return {
    cloud_model: raw.cloud_model?.trim() || d.cloud_model,
    candidate_count: intInRange(raw.candidate_count, 1, 8, d.candidate_count),
    history_turns: intInRange(raw.history_turns, 0, 20, d.history_turns),
    cloud_policy: policy && POLICIES.includes(policy) ? policy : d.cloud_policy,
    cloud_context: context && CONTEXTS.includes(context) ? context : d.cloud_context,
    prompt_version: raw.prompt_version?.trim() || d.prompt_version,
  };
}
