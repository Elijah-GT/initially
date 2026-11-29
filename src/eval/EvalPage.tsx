import { useEffect, useMemo, useRef, useState } from 'react';
import { chromeModelAvailability } from '../ai/chrome';
import { condenseContext } from '../ai/condense';
import { expandInCloud, expandOnDevice, judgeInCloud } from '../ai/expand';
import type { ExpansionContext } from '../ai/prompts';
import { countTerms, privateTerms, scrub } from '../core/privacy';
import { DEFAULT_CONFIG } from '../config';
import { findPhrases, recordPhrase, type Phrase } from '../core/phrases';
import { MAX_SAVED } from '../core/router';
import { loadJson, saveJson } from '../core/store';
import { DEMO_PROFILE } from '../probe/samples';
import { buildItems, type EvalItem } from './dataset';
import { RUNS, successIndex, summarize, type ItemResult, type RunResult, type RunSpec } from './metrics';
import { runItem } from './runner';

/** Pause after any cloud call, to stay inside the free tier's per-minute limit. */
const CLOUD_PAUSE_MS = 4000;
const STORE_KEY = 'initially.eval';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
const fmt = (v: number | null) => (v === null ? '—' : String(v));

type Runs = Record<string, RunResult>;

export function EvalPage() {
  const items = useMemo(() => buildItems(), []);
  const [availability, setAvailability] = useState('checking…');
  const [runs, setRuns] = useState<Runs>(() => loadJson<Runs>(STORE_KEY, {}));
  const [busy, setBusy] = useState<{ label: string; done: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<string | null>(null);
  const [copied, setCopied] = useState('');
  const stop = useRef(false);
  const nanoReady = availability === 'available';

  useEffect(() => {
    void chromeModelAvailability().then(setAvailability);
  }, []);
  useEffect(() => saveJson(STORE_KEY, runs), [runs]);

  const update = (id: string, fn: (r: RunResult) => RunResult) => setRuns((all) => (all[id] ? { ...all, [id]: fn(all[id]) } : all));

  async function run(spec: RunSpec, resume = false) {
    stop.current = false;
    setError('');
    const config = DEFAULT_CONFIG;
    const prior = resume ? (runs[spec.id]?.items ?? []) : [];
    const fresh: RunResult = resume
      ? { ...runs[spec.id], finishedAt: undefined }
      : { spec, startedAt: Date.now(), config: { ...config, nanoReady, availability }, items: [] };
    setRuns((all) => ({ ...all, [spec.id]: fresh }));
    setView(spec.id);
    // Phrase memory starts empty and learns each sentence as the user would say it.
    let phrases: Phrase[] = [];
    for (const done of items.slice(0, prior.length)) phrases = recordPhrase(phrases, done.target, Date.now());
    for (const [i, item] of items.entries()) {
      if (i < prior.length) continue;
      if (stop.current) break;
      setBusy({ label: spec.label, done: i, total: items.length });
      const context = (avoid: string[]) => ({ profile: DEMO_PROFILE, history: item.history, avoid });
      const memory = phrases;
      // Condensed runs: Nano writes the brief first, as the app does before typing starts.
      const terms = privateTerms(DEMO_PROFILE);
      let brief: string | undefined;
      let briefMs: number | undefined;
      if (spec.context === 'condensed' && nanoReady) {
        try {
          const c = await condenseContext(DEMO_PROFILE, item.history);
          brief = c.brief || undefined;
          briefMs = c.ms;
        } catch {
          brief = undefined;
        }
      }
      const said = spec.context === 'condensed' ? scrub(item.partnerSaid, terms).text : item.partnerSaid;
      const cloudCtx = (avoid: string[]): ExpansionContext => (spec.context === 'condensed' ? { brief, avoid } : context(avoid));
      let privateTermsSent = 0;
      let contextCharsSent = 0;
      try {
        const result = await runItem(item, spec, { policy: config.cloud_policy, count: config.candidate_count, nanoReady }, {
          memory: (s) => findPhrases(memory, s, MAX_SAVED),
          onDevice: async (s, avoid) => (await expandOnDevice(s, item.partnerSaid, context(avoid), config.candidate_count)).sentences,
          cloud: async (s, avoid) => {
            const ctx = cloudCtx(avoid);
            const sent = [ctx.brief ?? '', ctx.profile ?? '', ...(ctx.history ?? []), said].join(' ');
            privateTermsSent += countTerms(sent, terms);
            contextCharsSent += sent.trim().length;
            return (await expandInCloud(s, said, ctx, config.candidate_count)).sentences;
          },
        });
        const measured = { ...result, privateTermsSent, contextCharsSent, briefMs };
        update(spec.id, (r) => ({ ...r, items: [...r.items, measured] }));
        if (result.cloudCalls > 0) await sleep(CLOUD_PAUSE_MS);
      } catch (err) {
        setError(`${item.id}: ${errorText(err)}`);
      }
      phrases = recordPhrase(phrases, item.target, Date.now());
    }
    update(spec.id, (r) => ({ ...r, finishedAt: Date.now() }));
    setBusy(null);
  }

  async function judge(id: string) {
    stop.current = false;
    setError('');
    const target = runs[id];
    const todo = target.items.filter((r) => r.hitIndex < 0 && r.judgedIndex === undefined);
    for (const [i, r] of todo.entries()) {
      if (stop.current) break;
      setBusy({ label: `Judging ${target.spec.label}`, done: i, total: todo.length });
      let judgedIndex: number | null = null;
      if (r.candidates.length > 0) {
        try {
          judgedIndex = await judgeInCloud(r.target, r.candidates.map((c) => c.text));
        } catch (err) {
          setError(`${r.id}: ${errorText(err)}`);
          await sleep(CLOUD_PAUSE_MS);
          continue;
        }
        await sleep(CLOUD_PAUSE_MS);
      }
      update(id, (run) => ({ ...run, items: run.items.map((x) => (x.id === r.id ? { ...x, judgedIndex } : x)) }));
    }
    setBusy(null);
  }

  function cycleManual(id: string, itemId: string) {
    const next = (m: boolean | undefined) => (m === undefined ? true : m ? false : undefined);
    update(id, (run) => ({ ...run, items: run.items.map((x) => (x.id === itemId ? { ...x, manual: next(x.manual) } : x)) }));
  }

  const done = RUNS.filter((s) => runs[s.id]);
  const summaries = done.map((s) => summarize(runs[s.id]));

  async function copyJson() {
    const payload = {
      at: new Date().toISOString(),
      userAgent: navigator.userAgent,
      availability,
      summaries,
      runs: done.map((s) => runs[s.id]),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 1));
      setCopied('Copied.');
    } catch {
      setCopied('Copy failed; the browser blocked clipboard access.');
    }
  }

  const viewed = view ? runs[view] : null;
  const byId = new Map<string, EvalItem>(items.map((i) => [i.id, i]));

  return (
    <div className="probe">
      <header className="probe-head">
        <h1>
          Initially <span>evaluation</span>
        </h1>
        <p>
          {items.length} sentences in 28 short conversations ({items.filter((i) => !i.repeat).length} unique, {items.filter((i) => i.repeat).length}{' '}
          repeats), run through the same router as the app. Held out from prompt tuning. <a href="#/">Back to the app</a>
        </p>
      </header>

      <section className="step">
        <h2>Runs</h2>
        <p className={nanoReady ? 'ok' : 'bad'}>On-device model: {availability}</p>
        <p className="hint">
          Phrase memory starts empty and learns each sentence after its turn. Cloud runs pause {CLOUD_PAUSE_MS / 1000} s after each cloud call. The judge
          sends only these synthetic sentences to the cloud.
        </p>
        <div className="buttons">
          {RUNS.map((s) => (
            <button key={s.id} disabled={!!busy} onClick={() => void run(s)}>
              {s.label}
              <small>{runs[s.id] ? `${runs[s.id].items.length} done · start over` : 'not run'}</small>
            </button>
          ))}
          {RUNS.filter((s) => runs[s.id] && runs[s.id].items.length < items.length).map((s) => (
            <button key={`resume-${s.id}`} disabled={!!busy} onClick={() => void run(s, true)}>
              Resume {s.label}
              <small>from item {runs[s.id].items.length + 1}</small>
            </button>
          ))}
          {busy && <button onClick={() => (stop.current = true)}>Stop</button>}
        </div>
        {busy && (
          <p>
            {busy.label}: {busy.done} / {busy.total} <progress value={busy.done} max={busy.total} />
          </p>
        )}
        {error && <p className="bad mono">{error}</p>}
      </section>

      {summaries.length > 0 && (
        <section className="step">
          <h2>Results</h2>
          <table>
            <thead>
              <tr>
                <th>run</th>
                <th>n</th>
                <th>success (exact or same meaning)</th>
                <th>unique / repeats</th>
                <th>exact · first · 1 word off</th>
                <th>from this device</th>
                <th>items using cloud</th>
                <th>median first / success ms</th>
                <th>keys saved overall / when found</th>
                <th>private words / context chars sent</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {done.map((s, i) => {
                const m = summaries[i];
                const misses = runs[s.id].items.filter((r) => r.hitIndex < 0).length;
                return (
                  <tr key={s.id}>
                    <td>{s.label}</td>
                    <td>{m.n}</td>
                    <td>
                      <strong>
                        {m.success} ({m.successPct}%)
                      </strong>
                    </td>
                    <td>
                      {m.uniqueSuccessPct}% / {m.repeatSuccessPct}%
                    </td>
                    <td>
                      {m.exact} · {m.top1} · {m.near}
                    </td>
                    <td>
                      {m.localSharePct}% <small className="muted">(saved {m.bySource.saved}, nano {m.bySource['on-device']}, cloud {m.bySource.cloud})</small>
                    </td>
                    <td>
                      {m.itemsUsingCloud} <small className="muted">({m.cloudCalls} calls)</small>
                    </td>
                    <td>
                      {fmt(m.medianFirstMs)} / {fmt(m.medianSuccessMs)}
                    </td>
                    <td>
                      {m.keystrokesSavedPct}% / {m.keystrokesSavedWhenFoundPct}%
                    </td>
                    <td>
                      {fmt(m.privateTermsSent)} / {fmt(m.contextCharsSent)}
                      {m.medianBriefMs !== null && <small className="muted"> (brief {m.medianBriefMs} ms)</small>}
                    </td>
                    <td>
                      <div className="buttons">
                        <button onClick={() => setView(view === s.id ? null : s.id)}>{view === s.id ? 'Hide' : 'View'}</button>
                        <button disabled={!!busy || m.judged >= misses} onClick={() => void judge(s.id)}>
                          Judge misses
                          <small>
                            {m.judged}/{misses} judged
                          </small>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="buttons">
            <button onClick={() => void copyJson()}>Copy results as JSON</button>
            {copied && <span className="muted">{copied}</span>}
          </div>
        </section>
      )}

      {viewed && (
        <section className="step">
          <h2>{viewed.spec.label}</h2>
          <p className="hint">Click a row's result to override it: forced success, forced miss, then back to automatic (marked *).</p>
          <table>
            <thead>
              <tr>
                <th>id</th>
                <th>context</th>
                <th>typed</th>
                <th>meant</th>
                <th>result</th>
                <th>candidates</th>
              </tr>
            </thead>
            <tbody>
              {viewed.items.map((r: ItemResult) => {
                const at = successIndex(r);
                const item = byId.get(r.id);
                return (
                  <tr key={r.id}>
                    <td className="mono">
                      {r.id}
                      {r.repeat ? ' R' : ''}
                    </td>
                    <td className="muted">{item?.partnerSaid}</td>
                    <td className="mono">{r.typed}</td>
                    <td>{r.target}</td>
                    <td>
                      <button onClick={() => cycleManual(viewed.spec.id, r.id)} aria-label={`Override result for ${r.id}`}>
                        <span className={`tag ${at >= 0 ? 'pass' : 'fail'}`}>
                          {at >= 0 ? (r.hitIndex >= 0 ? 'exact' : 'same') : 'miss'}
                          {r.manual !== undefined ? '*' : ''}
                        </span>
                      </button>
                    </td>
                    <td>
                      <ul className="cands">
                        {r.candidates.map((c, i) => (
                          <li key={c.text} className={i === at ? 'ok' : ''}>
                            {c.text} <small className="muted">{c.source} · {r.arrivals[i]} ms</small>
                          </li>
                        ))}
                        {r.candidates.length === 0 && <li className="muted">{r.notes.join(' ') || 'no candidates'}</li>}
                      </ul>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
