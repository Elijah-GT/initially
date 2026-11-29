import { describe, expect, it, vi } from 'vitest';
import { parseAbbreviation } from '../core/abbrev';
import { matchesSlots, normalizeSentence } from '../core/verify';
import { SAMPLES } from '../probe/samples';
import { abbreviate, buildItems, SCENARIOS } from './dataset';
import { RUNS, successIndex, summarize, type ItemResult, type RunResult } from './metrics';
import { runItem } from './runner';

describe('evaluation set', () => {
  const items = buildItems();

  it('has 100 unique sentences plus 12 repeats', () => {
    expect(SCENARIOS).toHaveLength(28);
    expect(items).toHaveLength(112);
    expect(items.filter((i) => !i.repeat)).toHaveLength(100);
    expect(new Set(items.map((i) => normalizeSentence(i.target))).size).toBe(100);
  });

  it('every typed form fits its sentence, with exactly one spelled word in the keyword form', () => {
    for (const i of items) {
      expect(matchesSlots(i.target, parseAbbreviation(i.typedInitials)), i.typedInitials).toBe(true);
      const slots = parseAbbreviation(i.typedKeyword);
      expect(matchesSlots(i.target, slots), i.typedKeyword).toBe(true);
      expect(slots.filter((s) => s.kind === 'word'), i.typedKeyword).toHaveLength(1);
    }
  });

  it('is held out from the Phase 0 sentences used to tune prompts', () => {
    const phase0 = new Set(SAMPLES.map((s) => normalizeSentence(s.target)));
    expect(items.filter((i) => phase0.has(normalizeSentence(i.target)))).toEqual([]);
  });

  it('gives each item only earlier lines of its own conversation as history', () => {
    expect(items[0].history).toEqual([]);
    expect(items[1].history).toEqual(['Them: Good morning, Sam. How did you sleep?', 'Me: I slept pretty well last night']);
    for (const i of items) expect(i.history, i.id).not.toContain(`Me: ${i.target}`);
  });

  it('abbreviates with the spelled word first, middle or last', () => {
    expect(abbreviate('I want to go home', 'home')).toBe('iwtg home');
    expect(abbreviate('Soup and some bread', 'soup')).toBe(' soup asb');
    expect(abbreviate('Tell Maria I said hello', 'maria')).toBe('t maria ish');
    expect(() => abbreviate('Hello there', 'bye')).toThrow();
  });
});

const result = (over: Partial<ItemResult>): ItemResult => ({
  id: '1',
  typed: 'iwtgh',
  target: 'I want to go home',
  repeat: false,
  candidates: [
    { text: 'I want to go out', source: 'on-device' },
    { text: 'I want to go home', source: 'cloud' },
  ],
  arrivals: [1000, 2000],
  hitIndex: -1,
  nearIndex: 0,
  cloudCalls: 1,
  cloudReason: null,
  totalMs: 2000,
  notes: [],
  ...over,
});

describe('successIndex', () => {
  it("prefers a person's override, then an exact hit, then the judge", () => {
    expect(successIndex(result({ hitIndex: 1 }))).toBe(1);
    expect(successIndex(result({ judgedIndex: 0 }))).toBe(0);
    expect(successIndex(result({ judgedIndex: null }))).toBe(-1);
    expect(successIndex(result({ hitIndex: 1, manual: false }))).toBe(-1);
    expect(successIndex(result({ manual: true }))).toBe(0);
  });
});

describe('summarize', () => {
  it('counts sources, local share, latency and keystrokes, treating misses as typed in full', () => {
    const run: RunResult = {
      spec: RUNS[2],
      startedAt: 0,
      config: {},
      items: [
        result({ hitIndex: 1 }),
        result({ id: '2', candidates: [{ text: 'I want to go home', source: 'saved' }], arrivals: [5], hitIndex: 0, cloudCalls: 0, repeat: true }),
        result({ id: '3', hitIndex: -1, judgedIndex: null }),
      ],
    };
    const s = summarize(run);
    expect(s).toMatchObject({ n: 3, unique: 2, exact: 2, top1: 1, success: 2, uniqueSuccessPct: 50, repeatSuccessPct: 100, itemsUsingCloud: 2, judged: 1 });
    expect(s.bySource).toEqual({ saved: 1, 'on-device': 0, cloud: 1 });
    expect(s.localSharePct).toBe(50);
    expect(s.medianFirstMs).toBe(1000);
    expect(s.medianSuccessMs).toBe(1003);
    // Keys: 6 + 6 + (5 + 17) = 34 for 51 letters.
    expect(s.keystrokesSavedPct).toBeCloseTo(33.3, 1);
    expect(s.keystrokesSavedWhenFoundPct).toBeCloseTo(64.7, 1);
  });
});

describe('runItem', () => {
  const item = buildItems()[1]; // "Yes, some oatmeal please"

  it('uses the keyword form and records arrivals, hits and cloud calls', async () => {
    const deps = { memory: () => [], onDevice: vi.fn(async () => ['Yes, some oatmeal please', 'Yes, small oatmeal please']), cloud: vi.fn(async () => []) };
    const r = await runItem(item, RUNS[0], { policy: 'no_keyword', count: 5, nanoReady: true }, deps);
    expect(r.typed).toBe('ys oatmeal p');
    expect(r.hitIndex).toBe(0);
    expect(r.arrivals).toHaveLength(2);
    expect(r.cloudCalls).toBe(0);
  });

  it('counts cloud calls in Hybrid with initials only', async () => {
    const deps = { memory: () => [], onDevice: vi.fn(async () => []), cloud: vi.fn(async () => ['Yes, some oatmeal please']) };
    const r = await runItem(item, RUNS[2], { policy: 'no_keyword', count: 5, nanoReady: true }, deps);
    expect(r.typed).toBe('ysop');
    expect(r.cloudCalls).toBe(1);
    expect(r.cloudReason).toBe('no word spelled out');
    expect(r.candidates[r.hitIndex].source).toBe('cloud');
  });
});
