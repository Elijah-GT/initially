import { useCallback, useEffect, useMemo, useState } from 'react';
import { InferenceSource } from 'firebase/ai';
import { chromeModelAvailability } from '../ai/chrome';
import { CLOUD_MODEL, getConstrainedModel, getModel, type ConstrainedKind, type Mode } from '../ai/models';
import { expansionPrompt, medFactsPrompt, replyPrompt } from '../ai/prompts';
import { formatSlots, parseAbbreviation } from '../core/abbrev';
import { parseCandidates } from '../core/candidates';
import { checkCandidates, normalizeSentence, wordDifferences } from '../core/verify';
import { missingConfig, projectId } from '../firebase';
import { DEMO_PROFILE, MED_EXPECTED_DRUGS, MED_IDENTIFIERS, MED_PAGE, SAMPLES, type ExpansionSample } from './samples';

/** 'reply' predicts what the user says next from context alone; the typed initials are ignored. */
type Variant = 'expand-plain' | 'expand-fewshot' | ConstrainedKind | 'reply';
type Status = 'pass' | 'fail' | 'pending';

type Expansion = { source: string; ms: number; raw: string; valid: string[]; rejected: string[]; error?: string };
type SingleRun = Expansion & { id: number; mode: Mode; variant: Variant; typed: string };
/** hit: exact match; near: a candidate is at most one word off (a hint only; meaning still needs a person). */
type BatchRow = Expansion & { sample: ExpansionSample; typed: string; hit: boolean; top1: boolean; near: boolean };
/** input: 'initials' types every word as an initial; 'keyword' spells one key word out in full. */
type BatchInput = 'initials' | 'keyword';
type BatchRun = { id: number; variant: Variant; mode: Mode; input: BatchInput; rows: BatchRow[]; done: boolean };
type Trial = Record<string, string>;
type MedRun = { source: string; ms: number; raw: string; trials: Trial[]; error?: string };

const VARIANTS: { value: Variant; label: string }[] = [
  { value: 'expand-plain', label: 'Plain prompt' },
  { value: 'expand-fewshot', label: 'Few-shot (3 worked examples)' },
  { value: 'expand-pattern', label: 'Constrained: JSON pattern' },
  { value: 'expand-regex', label: 'Constrained: regex lines' },
  { value: 'expand-context', label: 'Constrained + profile + history' },
  { value: 'reply', label: 'Predict reply from context (no typing)' },
];

const MODES: { mode: Mode; label: string; note: string }[] = [
  { mode: 'ONLY_ON_DEVICE', label: 'On-device only', note: 'the go/no-go test' },
  { mode: 'PREFER_ON_DEVICE', label: 'Prefer on-device', note: 'what the app will use' },
  { mode: 'ONLY_IN_CLOUD', label: 'Cloud only', note: 'checks the cloud path and App Check' },
];

/** Pause between cloud calls in a batch so the free tier's per-minute limit isn't hit. */
const CLOUD_GAP_MS = 4000;
const MIN_HITS = 8;
const MAX_MEDIAN_MS = 2500;

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const variantLabel = (v: Variant) => VARIANTS.find((x) => x.value === v)?.label ?? v;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

async function expand(variant: Variant, mode: Mode, typed: string, partnerSaid: string, history: string[] = []): Promise<Expansion> {
  const slots = parseAbbreviation(typed);
  const started = performance.now();
  try {
    const constrained = variant === 'expand-pattern' || variant === 'expand-regex' || variant === 'expand-context';
    const model = constrained ? getConstrainedModel(variant, slots, mode) : getModel(variant, mode);
    const isReply = variant === 'reply';
    const context = variant === 'expand-context' || isReply ? { profile: DEMO_PROFILE, history } : {};
    const prompt = isReply
      ? replyPrompt(partnerSaid, 5, context)
      : expansionPrompt(slots, partnerSaid, 5, variant === 'expand-regex' ? 'lines' : 'json', context);
    const { response } = await model.generateContent(prompt);
    const raw = response.text();
    // Reply prediction has no initials to check, so every distinct candidate counts.
    const { valid, rejected } = isReply
      ? { valid: [...new Set(parseCandidates(raw))], rejected: [] }
      : checkCandidates(parseCandidates(raw), slots);
    return { source: String(response.inferenceSource ?? 'unknown'), ms: Math.round(performance.now() - started), raw, valid, rejected };
  } catch (err) {
    return { source: '—', ms: Math.round(performance.now() - started), raw: '', valid: [], rejected: [], error: errorText(err) };
  }
}

function parseTrials(raw: string): Trial[] {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const parsed = JSON.parse(text) as { trials?: unknown };
    if (!Array.isArray(parsed.trials)) return [];
    return parsed.trials
      .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object')
      .map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, String(v)])));
  } catch {
    return [];
  }
}

function summarize(run: BatchRun, same: (row: BatchRow) => boolean) {
  const ok = run.rows.filter((r) => !r.error);
  const returned = run.rows.reduce((n, r) => n + r.valid.length + r.rejected.length, 0);
  const valid = run.rows.reduce((n, r) => n + r.valid.length, 0);
  return {
    variant: run.variant,
    mode: run.mode,
    input: run.input,
    n: run.rows.length,
    done: run.done,
    hits: run.rows.filter((r) => r.hit).length,
    top1: run.rows.filter((r) => r.top1).length,
    near: run.rows.filter((r) => r.near).length,
    same: run.rows.filter(same).length,
    errors: run.rows.length - ok.length,
    medianMs: median(ok.map((r) => r.ms)),
    validRate: returned ? Math.round((valid / returned) * 100) : 0,
    allOnDevice: ok.length > 0 && ok.every((r) => r.source === InferenceSource.ON_DEVICE),
  };
}

function Tag({ status }: { status: Status }) {
  return <span className={`tag ${status}`}>{status}</span>;
}

function Candidates({ result }: { result: Expansion }) {
  if (result.error) return <span className="bad mono">{result.error}</span>;
  if (result.valid.length + result.rejected.length === 0) return <span className="muted mono">no candidates parsed: {result.raw || '(empty)'}</span>;
  return (
    <ul className="cands">
      {result.valid.map((c) => <li key={`v-${c}`} className="ok">{c}</li>)}
      {result.rejected.map((c) => <li key={`r-${c}`} className="bad muted">{c}</li>)}
    </ul>
  );
}

export function Probe() {
  const [availability, setAvailability] = useState('checking…');
  const [download, setDownload] = useState<number | null>(null);
  const [initState, setInitState] = useState<'idle' | 'working' | 'ready' | 'failed'>('idle');
  const [initError, setInitError] = useState('');

  const [typed, setTyped] = useState('iwtgh');
  const [partner, setPartner] = useState('Do you want anything before I leave?');
  const [variant, setVariant] = useState<Variant>('expand-plain');
  const [singleRunning, setSingleRunning] = useState<Mode | null>(null);
  const [singles, setSingles] = useState<SingleRun[]>([]);

  const [batchVariant, setBatchVariant] = useState<Variant>('expand-plain');
  const [batchMode, setBatchMode] = useState<Mode>('ONLY_ON_DEVICE');
  const [batches, setBatches] = useState<BatchRun[]>([]);
  const [batchInput, setBatchInput] = useState<BatchInput>('initials');
  const [graded, setGraded] = useState<Record<string, boolean>>({});
  const [viewId, setViewId] = useState<number | null>(null);

  const [med, setMed] = useState<MedRun | null>(null);
  const [medRunning, setMedRunning] = useState(false);
  const [copyNote, setCopyNote] = useState('');

  const configOk = missingConfig.length === 0;
  const batchRunning = batches.some((b) => !b.done);
  const busy = singleRunning !== null || batchRunning || medRunning;

  const refreshAvailability = useCallback(async () => {
    setAvailability('checking…');
    setAvailability(await chromeModelAvailability());
  }, []);

  useEffect(() => {
    void refreshAvailability();
  }, [refreshAvailability]);

  // Must run inside the click handler: Chrome only starts the model download on a user gesture.
  function initializeModel() {
    setInitState('working');
    setInitError('');
    try {
      getModel('expand-plain', 'ONLY_ON_DEVICE')
        .initializeDeviceModel((value) => setDownload(value))
        .then(() => {
          setInitState('ready');
          void refreshAvailability();
        })
        .catch((err: unknown) => {
          setInitState('failed');
          setInitError(errorText(err));
        });
    } catch (err) {
      setInitState('failed');
      setInitError(errorText(err));
    }
  }

  async function runSingle(mode: Mode) {
    setSingleRunning(mode);
    const result = await expand(variant, mode, typed, partner);
    setSingles((prev) => [{ ...result, id: Date.now(), mode, variant, typed }, ...prev]);
    setSingleRunning(null);
  }

  async function runBatch() {
    const id = Date.now();
    const mode = batchMode;
    const runVariant = batchVariant;
    const input = batchInput;
    setBatches((prev) => [{ id, variant: runVariant, mode, input, rows: [], done: false }, ...prev]);
    for (const [i, sample] of SAMPLES.entries()) {
      if (mode === 'ONLY_IN_CLOUD' && i > 0) await sleep(CLOUD_GAP_MS);
      const typed = input === 'keyword' ? (sample.typedKeyword ?? sample.typed) : sample.typed;
      const result = await expand(runVariant, mode, typed, sample.partnerSaid, sample.history);
      const target = normalizeSentence(sample.target);
      const row: BatchRow = {
        ...result,
        sample,
        typed,
        hit: result.valid.some((c) => normalizeSentence(c) === target),
        top1: result.valid.length > 0 && normalizeSentence(result.valid[0]) === target,
        near: result.valid.some((c) => wordDifferences(c, sample.target) <= 1),
      };
      setBatches((prev) => prev.map((b) => (b.id === id ? { ...b, rows: [...b.rows, row] } : b)));
    }
    setBatches((prev) => prev.map((b) => (b.id === id ? { ...b, done: true } : b)));
  }

  async function runMed() {
    setMedRunning(true);
    const started = performance.now();
    try {
      const { response } = await getModel('medfacts', 'ONLY_ON_DEVICE').generateContent(medFactsPrompt(MED_PAGE));
      const raw = response.text();
      setMed({ source: String(response.inferenceSource ?? 'unknown'), ms: Math.round(performance.now() - started), raw, trials: parseTrials(raw) });
    } catch (err) {
      setMed({ source: '—', ms: Math.round(performance.now() - started), raw: '', trials: [], error: errorText(err) });
    }
    setMedRunning(false);
  }

  const isSame = useCallback(
    (runId: number, row: BatchRow) => graded[`${runId}:${row.sample.typed}`] ?? row.hit,
    [graded],
  );
  const summaries = useMemo(() => batches.map((b) => summarize(b, (r) => isSame(b.id, r))), [batches, isSame]);
  const latest = batches[0];
  const viewed = batches.find((b) => b.id === viewId) ?? latest;

  const medCheck = useMemo(() => {
    if (!med || med.error) return null;
    const drugs = MED_EXPECTED_DRUGS.filter((d) => med.trials.some((t) => (t.drug ?? '').toLowerCase().includes(d)));
    const leaks = MED_IDENTIFIERS.filter((idText) => med.raw.toLowerCase().includes(idText));
    return { drugs, leaks };
  }, [med]);

  const verdict = useMemo(() => {
    const onDeviceAnswer =
      singles.some((r) => r.mode === 'ONLY_ON_DEVICE' && !r.error && r.source === InferenceSource.ON_DEVICE) ||
      summaries.some((s) => s.mode === 'ONLY_ON_DEVICE' && s.allOnDevice);
    const deviceBatches = summaries.filter((s) => s.mode === 'ONLY_ON_DEVICE' && s.done && s.n === SAMPLES.length);
    const best = [...deviceBatches].sort((a, b) => b.same - a.same || a.medianMs - b.medianMs)[0];
    const cloudOk = singles.some((r) => r.mode === 'ONLY_IN_CLOUD' && !r.error && r.source === InferenceSource.IN_CLOUD);
    const triedCloud = singles.some((r) => r.mode === 'ONLY_IN_CLOUD');
    const triedDevice = singles.some((r) => r.mode === 'ONLY_ON_DEVICE') || summaries.some((s) => s.mode === 'ONLY_ON_DEVICE');

    const a: Status = onDeviceAnswer ? 'pass' : triedDevice ? 'fail' : 'pending';
    const b: Status = best ? (best.same >= MIN_HITS ? 'pass' : 'fail') : 'pending';
    const c: Status = best ? (best.medianMs <= MAX_MEDIAN_MS ? 'pass' : 'fail') : 'pending';
    const d: Status = cloudOk ? 'pass' : triedCloud ? 'fail' : 'pending';
    const all = [a, b, c, d];
    const overall = all.every((s) => s === 'pass') ? 'GO' : all.includes('fail') ? 'NO-GO so far' : 'Not finished';
    return { a, b, c, d, best, overall };
  }, [singles, summaries]);

  function copySummary() {
    const text = JSON.stringify(
      {
        when: new Date().toISOString(),
        browser: navigator.userAgent,
        availability,
        cloudModel: CLOUD_MODEL,
        verdict: { ...verdict, best: verdict.best ?? null },
        singles: singles.map(({ id: _id, raw: _raw, ...rest }) => rest),
        batches: summaries,
        med: med ? { source: med.source, ms: med.ms, error: med.error, trials: med.trials, check: medCheck } : null,
      },
      null,
      2,
    );
    navigator.clipboard
      .writeText(text)
      .then(() => setCopyNote('Copied. Paste it into the chat.'))
      .catch(() => setCopyNote('Copy failed. Select the text below instead.'));
  }

  return (
    <main className="probe">
      <header className="probe-head">
        <h1>Initially <span>Phase 0 probe</span></h1>
        <p>Can Gemini Nano expand initials into sentences on this machine, through Firebase AI Logic?</p>
      </header>

      <section className="step">
        <h2><span className="n">1</span>Firebase config</h2>
        {configOk ? (
          <p className="ok">Project <code>{projectId}</code> loaded from .env.local.</p>
        ) : (
          <p className="bad">Missing in .env.local: <code>{missingConfig.join(', ')}</code></p>
        )}
      </section>

      <section className="step">
        <h2><span className="n">2</span>Chrome on-device model</h2>
        <p>
          Prompt API status: <code className={availability === 'available' ? 'ok' : undefined}>{availability}</code>{' '}
          <button type="button" onClick={() => void refreshAvailability()}>Check again</button>
        </p>
        {availability === 'no-api' && (
          <p className="hint">
            Chrome isn't exposing the Prompt API here. Use desktop Chrome on localhost, enable{' '}
            <code>chrome://flags/#prompt-api-for-gemini-nano-multimodal-input</code>, then relaunch Chrome.
          </p>
        )}
      </section>

      <section className="step">
        <h2><span className="n">3</span>Load the model</h2>
        <p>
          <button type="button" onClick={initializeModel} disabled={!configOk || initState === 'working'}>
            Initialize on-device model
          </button>{' '}
          <span className="mono">
            {initState === 'working' && (download === null ? 'starting…' : `downloading ${(download * 100).toFixed(1)}%`)}
            {initState === 'ready' && 'ready'}
            {initState === 'failed' && 'failed'}
          </span>
        </p>
        {download !== null && initState === 'working' && <progress max={1} value={download} aria-label="Model download progress" />}
        {initError && <p className="bad mono">{initError}</p>}
      </section>

      <section className="step">
        <h2><span className="n">4</span>One abbreviation, three modes</h2>
        <div className="fields">
          <label className="field">
            They said
            <input type="text" value={partner} onChange={(e) => setPartner(e.target.value)} size={40} />
          </label>
          <label className="field">
            Typed
            <input type="text" value={typed} onChange={(e) => setTyped(e.target.value)} size={14} />
          </label>
          <label className="field">
            Prompt
            <select value={variant} onChange={(e) => setVariant(e.target.value as Variant)}>
              {VARIANTS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
            </select>
          </label>
        </div>
        <p className="muted mono">Slots: {formatSlots(parseAbbreviation(typed)) || '(none)'}</p>
        <div className="buttons">
          {MODES.map(({ mode, label, note }) => (
            <button key={mode} type="button" onClick={() => void runSingle(mode)} disabled={!configOk || busy}>
              {singleRunning === mode ? 'Running…' : label}
              <small>{note}</small>
            </button>
          ))}
        </div>
        {singles.length > 0 && (
          <table>
            <thead>
              <tr><th>mode</th><th>prompt</th><th>typed</th><th>inferenceSource</th><th>time</th><th>candidates (✓ fits, ✗ rejected)</th></tr>
            </thead>
            <tbody>
              {singles.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{r.mode}</td>
                  <td>{variantLabel(r.variant)}</td>
                  <td className="mono">{r.typed}</td>
                  <td className={`mono ${r.source === InferenceSource.ON_DEVICE ? 'ok' : ''}`}>{r.source}</td>
                  <td className="mono">{r.ms} ms</td>
                  <td><Candidates result={r} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="step">
        <h2><span className="n">5</span>Batch test: 20 abbreviations</h2>
        <p className="hint">
          A hit means the intended sentence is among the candidates that fit the initials. Cloud batches pause{' '}
          {CLOUD_GAP_MS / 1000} s between calls to stay under the free tier's rate limit.
        </p>
        <div className="fields">
          <label className="field">
            Prompt
            <select value={batchVariant} onChange={(e) => setBatchVariant(e.target.value as Variant)}>
              {VARIANTS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
            </select>
          </label>
          <label className="field">
            Mode
            <select value={batchMode} onChange={(e) => setBatchMode(e.target.value as Mode)}>
              <option value="ONLY_ON_DEVICE">On-device only</option>
              <option value="ONLY_IN_CLOUD">Cloud only (for comparison)</option>
            </select>
          </label>
          <label className="field">
            Input
            <select value={batchInput} onChange={(e) => setBatchInput(e.target.value as BatchInput)}>
              <option value="initials">Initials only (iwtgh)</option>
              <option value="keyword">Initials + one word spelled (iwtg home)</option>
            </select>
          </label>
          <button type="button" onClick={() => void runBatch()} disabled={!configOk || busy}>
            {batchRunning ? `Running ${latest?.rows.length ?? 0}/${SAMPLES.length}…` : 'Run batch'}
          </button>
        </div>

        {summaries.length > 0 && (
          <table>
            <thead>
              <tr><th>prompt</th><th>mode</th><th>exact hits</th><th>1 word off</th><th>means the same (graded)</th><th>first choice exact</th><th>fits initials</th><th>median</th><th>errors</th><th></th></tr>
            </thead>
            <tbody>
              {summaries.map((s, i) => (
                <tr key={batches[i].id}>
                  <td>{variantLabel(s.variant)}{s.input === 'keyword' ? ' · 1 word spelled' : ''}</td>
                  <td className="mono">{s.mode}{s.done ? '' : ' (running)'}</td>
                  <td className="mono">{s.hits}/{s.n}</td>
                  <td className="mono">{s.near}/{s.n}</td>
                  <td className={`mono ${s.same >= MIN_HITS ? 'ok' : ''}`}>{s.same}/{s.n}</td>
                  <td className="mono">{s.top1}/{s.n}</td>
                  <td className="mono">{s.validRate}%</td>
                  <td className="mono">{s.medianMs} ms</td>
                  <td className="mono">{s.errors}</td>
                  <td>
                    <button type="button" onClick={() => setViewId(batches[i].id)} disabled={viewed?.id === batches[i].id}>
                      {viewed?.id === batches[i].id ? 'Viewing' : 'View'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {viewed && viewed.rows.length > 0 && (
          <details open>
            <summary>
              {variantLabel(viewed.variant)}, {viewed.mode}
              {viewed.input === 'keyword' ? ', 1 word spelled' : ''}: item by item. Tick "same" when any candidate says what was meant.
            </summary>
            <table>
              <thead>
                <tr><th>typed</th><th>meant</th><th>exact</th><th>same</th><th>source</th><th>time</th><th>candidates</th></tr>
              </thead>
              <tbody>
                {viewed.rows.map((r) => (
                  <tr key={r.sample.typed}>
                    <td className="mono">{r.typed}</td>
                    <td>{r.sample.target}</td>
                    <td className={`mono ${r.hit ? 'ok' : r.near ? '' : 'bad'}`}>
                      {r.hit ? (r.top1 ? 'yes, 1st' : 'yes') : r.near ? '1 word off' : 'no'}
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`A candidate means the same as "${r.sample.target}"`}
                        checked={isSame(viewed.id, r)}
                        onChange={(e) => setGraded((prev) => ({ ...prev, [`${viewed.id}:${r.sample.typed}`]: e.target.checked }))}
                      />
                    </td>
                    <td className="mono">{r.source}</td>
                    <td className="mono">{r.ms} ms</td>
                    <td><Candidates result={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </section>

      <section className="step">
        <h2><span className="n">6</span>Fallback idea: medication facts from a record page</h2>
        <p className="hint">On-device only. A synthetic page; a good answer lists 3 trials and none of the identifiers.</p>
        <button type="button" onClick={() => void runMed()} disabled={!configOk || busy}>
          {medRunning ? 'Running…' : 'Extract on-device'}
        </button>
        {med && (
          <div className="med">
            <p className="mono">
              {med.source} · {med.ms} ms
              {medCheck && ` · found ${medCheck.drugs.length}/${MED_EXPECTED_DRUGS.length} drugs · identifiers leaked: ${medCheck.leaks.length ? medCheck.leaks.join(', ') : 'none'}`}
            </p>
            {med.error && <p className="bad mono">{med.error}</p>}
            {med.trials.length > 0 ? (
              <table>
                <thead>
                  <tr>{Object.keys(med.trials[0]).map((k) => <th key={k}>{k}</th>)}</tr>
                </thead>
                <tbody>
                  {med.trials.map((t, i) => (
                    <tr key={i}>{Object.keys(med.trials[0]).map((k) => <td key={k}>{t[k]}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            ) : (
              !med.error && <pre>{med.raw}</pre>
            )}
          </div>
        )}
        <details>
          <summary>Record page sent</summary>
          <pre>{MED_PAGE}</pre>
        </details>
      </section>

      <section className="step">
        <h2><span className="n">7</span>Verdict: {verdict.overall}</h2>
        <ul className="verdict-list">
          <li><Tag status={verdict.a} /> (a) An on-device-only call answered with <code>inferenceSource = on_device</code></li>
          <li>
            <Tag status={verdict.b} /> (b) Best on-device batch has at least {MIN_HITS} of {SAMPLES.length} rows where a
            candidate means the same (exact hits count automatically; tick the rest)
            {verdict.best && ` (${variantLabel(verdict.best.variant)}: ${verdict.best.same})`}
          </li>
          <li>
            <Tag status={verdict.c} /> (c) That batch's median time is {MAX_MEDIAN_MS} ms or less
            {verdict.best && ` (${verdict.best.medianMs} ms)`}
          </li>
          <li><Tag status={verdict.d} /> (d) A cloud-only call answered through App Check</li>
        </ul>
        <p>
          <button type="button" onClick={copySummary}>Copy results as JSON</button> <span className="mono">{copyNote}</span>
        </p>
      </section>
    </main>
  );
}
