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
  prompt_version: string;
};

export const DEFAULT_CONFIG: AppConfig = {
  cloud_model: CLOUD_MODEL,
  candidate_count: 5,
  history_turns: 6,
  cloud_policy: 'no_keyword',
  prompt_version: 'v1',
};
