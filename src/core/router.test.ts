import { describe, expect, it, vi } from 'vitest';
import { parseAbbreviation } from './abbrev';
import { cloudReason, keystrokesSaved, mergeCandidates, route, shouldRunNano, type RouteDeps, type RouteRequest } from './router';

const req = (typed: string, extra: Partial<RouteRequest> = {}): RouteRequest => ({
  slots: parseAbbreviation(typed),
  mode: 'hybrid',
  policy: 'no_keyword',
  count: 5,
  nanoReady: true,
  ...extra,
});

type MockDeps = RouteDeps & { onDevice: ReturnType<typeof vi.fn>; cloud: ReturnType<typeof vi.fn> };

function deps(over: Partial<RouteDeps> = {}): MockDeps {
  return {
    memory: () => [],
    onDevice: vi.fn(async () => ['I want to go home', 'I wish to go home']),
    cloud: vi.fn(async () => ['I want to get help']),
    ...over,
  } as MockDeps;
}

describe('cloudReason', () => {
  it('never sends anything to the cloud in Private mode', () => {
    for (const nano of [undefined, 'ok', 'error', 'empty'] as const) {
      expect(cloudReason(req('iwtgh', { mode: 'private' }), nano)).toBeNull();
      expect(cloudReason(req('iwtgh', { mode: 'private', nanoReady: false, rejected: ['x'] }), nano)).toBeNull();
    }
  });

  it('escalates initials-only input under the no_keyword policy', () => {
    expect(cloudReason(req('iwtgh'))).toBe('no-keyword');
    expect(cloudReason(req('iwtgh', { policy: 'on_request' }))).toBeNull();
  });

  it('keeps a spelled word on-device unless Nano fails', () => {
    expect(cloudReason(req('iwtg home'))).toBeNull();
    expect(cloudReason(req('iwtg home'), 'ok')).toBeNull();
    expect(cloudReason(req('iwtg home'), 'error')).toBe('nano-error');
    expect(cloudReason(req('iwtg home'), 'empty')).toBe('nano-empty');
  });

  it('gives "None of these" and a missing model priority', () => {
    expect(cloudReason(req('iwtg home', { rejected: ['I want to go home'] }))).toBe('none-of-these');
    expect(cloudReason(req('iwtg home', { nanoReady: false }))).toBe('nano-unavailable');
  });

  it('does nothing for empty input', () => {
    expect(cloudReason(req(''))).toBeNull();
    expect(shouldRunNano(req(''))).toBe(false);
  });
});

describe('shouldRunNano', () => {
  it('skips Nano on a Hybrid retry but retries it in Private mode', () => {
    expect(shouldRunNano(req('iwtgh', { rejected: ['x'] }))).toBe(false);
    expect(shouldRunNano(req('iwtgh', { mode: 'private', rejected: ['x'] }))).toBe(true);
    expect(shouldRunNano(req('iwtgh', { nanoReady: false }))).toBe(false);
  });
});

describe('mergeCandidates', () => {
  it('appends in order, dropping repeats and turned-down sentences', () => {
    const merged = mergeCandidates(
      [{ text: 'I want to go home', source: 'saved' }],
      [
        { text: 'I want to go home.', source: 'on-device' },
        { text: 'I wish to go home', source: 'on-device' },
        { text: 'I wanted to go home', source: 'on-device' },
      ],
      ['I wanted to go home'],
    );
    expect(merged.map((c) => c.text)).toEqual(['I want to go home', 'I wish to go home']);
  });
});

describe('route', () => {
  it('Private mode never calls the cloud, even when Nano throws', async () => {
    const d = deps({ onDevice: vi.fn(async () => Promise.reject(new Error('boom'))) });
    const final = await route(req('iwtgh', { mode: 'private' }), d, () => {});
    expect(d.cloud).not.toHaveBeenCalled();
    expect(final.candidates).toEqual([]);
    expect(final.notes.join(' ')).toMatch(/Spell out one word/);
  });

  it('Private mode with no model makes no AI calls at all', async () => {
    const d = deps();
    const final = await route(req('iwtgh', { mode: 'private', nanoReady: false }), d, () => {});
    expect(d.onDevice).not.toHaveBeenCalled();
    expect(d.cloud).not.toHaveBeenCalled();
    expect(final.notes.join(' ')).toMatch(/never uses the cloud/);
  });

  it('shows saved phrases first, then on-device, and keeps a spelled word local', async () => {
    const d = deps({ memory: () => ['I want to go home'] });
    const updates: string[][] = [];
    const final = await route(req('iwtg home'), d, (s) => updates.push(s.candidates.map((c) => c.source)));
    expect(updates[0]).toEqual(['saved']);
    expect(final.candidates.map((c) => [c.source, c.text])).toEqual([
      ['saved', 'I want to go home'],
      ['on-device', 'I wish to go home'],
    ]);
    expect(d.cloud).not.toHaveBeenCalled();
    expect(final.done).toBe(true);
    expect(final.pending).toEqual([]);
  });

  it('escalates to the cloud when Nano throws in Hybrid mode (the SDK does not)', async () => {
    const d = deps({ onDevice: vi.fn(async () => Promise.reject(new Error('session lost'))), cloud: vi.fn(async () => ['I want to go home']) });
    const final = await route(req('iwtg home'), d, () => {});
    expect(d.cloud).toHaveBeenCalledWith(expect.anything(), [], 'nano-error');
    expect(final.candidates).toEqual([expect.objectContaining({ source: 'cloud', reason: 'nano-error', text: 'I want to go home' })]);
  });

  it('runs Nano and the cloud together for initials only', async () => {
    const d = deps();
    const final = await route(req('iwtgh'), d, () => {});
    expect(d.onDevice).toHaveBeenCalled();
    expect(d.cloud).toHaveBeenCalledWith(expect.anything(), [], 'no-keyword');
    expect(final.candidates.map((c) => c.source).sort()).toEqual(['cloud', 'on-device', 'on-device']);
  });

  it('drops cloud sentences that do not fit the initials', async () => {
    const d = deps({ onDevice: vi.fn(async () => []), cloud: vi.fn(async () => ['Take me home', 'I want to go home']) });
    const final = await route(req('iwtgh'), d, () => {});
    expect(final.candidates.map((c) => c.text)).toEqual(['I want to go home']);
  });

  it('"None of these" in Hybrid goes straight to the cloud with the turned-down sentences', async () => {
    const d = deps({ cloud: vi.fn(async () => ['I wish to go home', 'I want to get help']) });
    const final = await route(req('iwtgh', { rejected: ['I wish to go home'] }), d, () => {});
    expect(d.onDevice).not.toHaveBeenCalled();
    expect(d.cloud).toHaveBeenCalledWith(expect.anything(), ['I wish to go home'], 'none-of-these');
    expect(final.candidates.map((c) => c.text)).toEqual(['I want to get help']);
  });

  it('keeps going when the cloud fails', async () => {
    const d = deps({ cloud: vi.fn(async () => Promise.reject(new Error('429'))) });
    const final = await route(req('iwtgh'), d, () => {});
    expect(final.candidates.length).toBe(2);
    expect(final.notes).toContain('Cloud failed: 429');
  });
});

describe('cloud-first policy (always)', () => {
  const always = (typed: string, extra: Partial<RouteRequest> = {}) => req(typed, { policy: 'always', ...extra });

  it('sends every Hybrid input to the cloud first, with or without a spelled word', () => {
    expect(cloudReason(always('iwtg home'))).toBe('hybrid');
    expect(cloudReason(always('iwtgh'))).toBe('hybrid');
    expect(shouldRunNano(always('iwtg home'))).toBe(false);
    expect(cloudReason(always('iwtgh', { mode: 'private' }))).toBeNull();
    expect(shouldRunNano(always('iwtgh', { mode: 'private' }))).toBe(true);
  });

  it('does not run Nano when the cloud finds a fit', async () => {
    const d = deps({ cloud: vi.fn(async () => ['I want to go home']) });
    const final = await route(always('iwtg home'), d, () => {});
    expect(d.onDevice).not.toHaveBeenCalled();
    expect(final.candidates).toEqual([expect.objectContaining({ source: 'cloud', reason: 'hybrid' })]);
  });

  it('falls back to Nano when the cloud fails or finds nothing', async () => {
    for (const cloud of [vi.fn(async () => Promise.reject(new Error('offline'))), vi.fn(async () => ['Nope'])]) {
      const d = deps({ cloud });
      const final = await route(always('iwtg home'), d, () => {});
      expect(d.onDevice).toHaveBeenCalled();
      expect(final.candidates.map((c) => c.source)).toEqual(['on-device', 'on-device']);
      expect(final.pending).toEqual([]);
    }
  });
});

describe('keystrokesSaved', () => {
  it('counts the typed keys plus one pick against the full sentence', () => {
    expect(keystrokesSaved('iwtgh', 'I want to go home')).toBeCloseTo(1 - 6 / 17);
    expect(keystrokesSaved('', '')).toBe(0);
    expect(keystrokesSaved('a very long input', 'Hi')).toBe(0);
  });
});
