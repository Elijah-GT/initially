import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, parseConfig } from './config';

describe('parseConfig', () => {
  it('reads valid Remote Config strings', () => {
    expect(parseConfig({ cloud_policy: 'on_request', candidate_count: '3', history_turns: '0', cloud_model: 'm', prompt_version: 'v2' })).toEqual({
      cloud_policy: 'on_request',
      candidate_count: 3,
      history_turns: 0,
      cloud_model: 'm',
      prompt_version: 'v2',
    });
  });

  it('falls back to defaults for missing, malformed or out-of-range values', () => {
    expect(parseConfig({})).toEqual(DEFAULT_CONFIG);
    expect(parseConfig({ cloud_policy: 'always', candidate_count: '50', history_turns: '2.5', cloud_model: '  ' })).toEqual(DEFAULT_CONFIG);
  });
});
