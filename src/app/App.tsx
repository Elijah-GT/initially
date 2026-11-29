import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { chromeModelAvailability } from '../ai/chrome';
import { condenseCache } from '../ai/condense';
import { expandInCloud, expandOnDevice, initializeOnDevice } from '../ai/expand';
import { expansionPrompt, type ExpansionContext } from '../ai/prompts';
import { DEFAULT_CONFIG, type AppConfig } from '../config';
import { formatSlots, parseAbbreviation, type Slot } from '../core/abbrev';
import { privateTerms, scrub } from '../core/privacy';
import { findPhrases, mergePhrases, recordPhrase, removePhrase, STARTER_PHRASES, type Phrase } from '../core/phrases';
import { CLOUD_REASON_TEXT, MAX_SAVED, route, type Candidate, type PrivacyMode, type RouteState } from '../core/router';
import { loadJson, saveJson } from '../core/store';
import { DEMO_PROFILE } from '../probe/samples';
import { appendCapped, promptContext, type CloudLogEntry, type Turn } from './conversation';
import { DwellButton, DwellContext } from './Dwell';
import { Keyboard } from './Keyboard';
import { applyKey, DWELL_CHOICES, TEXT_SIZES, type ScreenKey, type TextSize } from './keys';
import { speak, useVoices } from './speech';

/** Pause after the last key before asking the models, so a word in progress isn't sent half-typed. */
const DEBOUNCE_MS = 600;
const MAX_KEY = 8;

const KEYS = {
  mode: 'initially.mode',
  profile: 'initially.profile',
  phrases: 'initially.phrases',
  cloudLog: 'initially.cloudLog',
  voice: 'initially.voice',
  sync: 'initially.sync',
  keyboard: 'initially.keyboard',
  dwell: 'initially.dwell',
  textSize: 'initially.textSize',
};

type SyncModule = typeof import('../cloud/sync');

function usePersisted<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => loadJson(key, initial));
  useEffect(() => saveJson(key, value), [key, value]);
  return [value, setValue] as const;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

type Panel = 'about' | 'phrases' | 'log' | 'settings' | null;

function badge(c: Candidate): string {
  if (c.source === 'saved') return 'Saved';
  if (c.source === 'on-device') return `On-device · ${c.ms} ms`;
  return `Cloud · ${c.reason ? CLOUD_REASON_TEXT[c.reason] : ''} · ${c.ms} ms`;
}

/** Whether the next letter typed goes into a spelled word: pieces between single spaces alternate. */
function spellingWord(typed: string): boolean {
  return typed.replace(/ {2,}/g, ' ').split(' ').length % 2 === 0;
}

export function App() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [configSource, setConfigSource] = useState<'remote' | 'default'>('default');
  const [syncOn, setSyncOn] = usePersisted(KEYS.sync, false);
  const [syncStatus, setSyncStatus] = useState('');
  const syncRef = useRef<{ sync: SyncModule; uid: string } | null>(null);
  const [typed, setTyped] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [partnerDraft, setPartnerDraft] = useState('');
  const [mode, setMode] = usePersisted<PrivacyMode>(KEYS.mode, 'private');
  const [profile, setProfile] = usePersisted(KEYS.profile, DEMO_PROFILE);
  const [phrases, setPhrases] = usePersisted<Phrase[]>(KEYS.phrases, STARTER_PHRASES);
  const [cloudLog, setCloudLog] = usePersisted<CloudLogEntry[]>(KEYS.cloudLog, []);
  const [voice, setVoice] = usePersisted(KEYS.voice, '');
  const [showKeyboard, setShowKeyboard] = usePersisted(KEYS.keyboard, false);
  const [dwellMs, setDwellMs] = usePersisted(KEYS.dwell, 0);
  const [textSize, setTextSize] = usePersisted<TextSize>(KEYS.textSize, 'normal');
  const zoom = TEXT_SIZES.find((t) => t.id === textSize)?.zoom ?? 1;
  const voices = useVoices();

  const [availability, setAvailability] = useState('checking…');
  const [download, setDownload] = useState<number | null>(null);
  const [initError, setInitError] = useState('');

  const [result, setResult] = useState<{ key: string; state: RouteState } | null>(null);
  const [rejected, setRejected] = useState<string[]>([]);
  const [stats, setStats] = useState({ typed: 0, full: 0, picks: 0 });
  const [panel, setPanel] = useState<Panel>(null);

  const runId = useRef(0);
  const condense = useMemo(() => condenseCache(), []);
  const condensed = mode === 'hybrid' && config.cloud_context === 'condensed';
  const inputRef = useRef<HTMLInputElement>(null);
  const slots = useMemo(() => parseAbbreviation(typed), [typed]);
  const slotKey = formatSlots(slots);
  const nanoReady = availability === 'available';

  // Values the async run reads at call time, so editing the profile doesn't re-run the models.
  const latest = useRef({ phrases, turns, profile, mode });
  latest.current = { phrases, turns, profile, mode };

  const refreshAvailability = useCallback(async () => setAvailability(await chromeModelAvailability()), []);
  useEffect(() => {
    void refreshAvailability();
  }, [refreshAvailability]);

  // Remote Config: defaults apply at once; fetched and live-updated values replace them. Loaded lazily.
  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    void import('../cloud/remoteConfig')
      .then(({ watchConfig }) => {
        if (cancelled) return;
        stop = watchConfig((next, source) => {
          setConfig(next);
          setConfigSource(source);
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  // Condensed context: Nano writes the brief as soon as the conversation changes, before typing starts.
  useEffect(() => {
    if (!condensed || !nanoReady) return;
    const timer = setTimeout(() => {
      const { history } = promptContext(turns, config.history_turns);
      void condense(profile.trim(), history);
    }, 1000);
    return () => clearTimeout(timer);
  }, [condensed, nanoReady, turns, profile, config.history_turns, condense]);

  // Opt-in sync: sign in anonymously, merge this device's phrases with the account's, then follow the account.
  useEffect(() => {
    if (!syncOn) {
      setSyncStatus('');
      return;
    }
    let cancelled = false;
    let stop = () => {};
    setSyncStatus('Connecting…');
    void (async () => {
      try {
        const sync = await import('../cloud/sync');
        const { uid } = await sync.ensureSignedIn();
        const [remotePhrases, remoteProfile] = await Promise.all([sync.fetchPhrases(uid), sync.fetchProfile(uid)]);
        if (cancelled) return;
        const merged = mergePhrases(latest.current.phrases, remotePhrases);
        setPhrases(merged);
        // Writes go to the offline cache at once and reach the server when it's reachable.
        sync.savePhrases(uid, merged).catch((err: unknown) => setSyncStatus(`Sync error: ${errorText(err)}`));
        if (remoteProfile !== null) setProfile(remoteProfile);
        else sync.saveProfile(uid, latest.current.profile).catch(() => {});
        syncRef.current = { sync, uid };
        stop = sync.watchPhrases(uid, setPhrases, (err) => setSyncStatus(`Sync error: ${err.message}`));
        setSyncStatus(`On · anonymous account ${uid.slice(0, 6)}…`);
      } catch (err) {
        if (!cancelled) setSyncStatus(`Sync failed: ${errorText(err)}`);
      }
    })();
    return () => {
      cancelled = true;
      stop();
      syncRef.current = null;
    };
  }, [syncOn, setPhrases, setProfile]);

  // Profile edits reach the synced account after a short pause.
  useEffect(() => {
    const target = syncRef.current;
    if (!target) return;
    const timer = setTimeout(() => target.sync.saveProfile(target.uid, profile).catch(() => {}), 1000);
    return () => clearTimeout(timer);
  }, [profile]);

  const run = useCallback(
    (forSlots: Slot[], rejectedNow: string[]) => {
      const id = ++runId.current;
      const key = formatSlots(forSlots);
      const { phrases, turns, profile, mode } = latest.current;
      const { partnerSaid, history } = promptContext(turns, config.history_turns);
      const context = (avoid: string[]) => ({ profile: profile.trim() || undefined, history, avoid });
      // What the cloud gets. Condensed: Nano's brief instead of the profile and earlier lines, and the
      // last line with private terms removed by code. Full: the profile and history as written.
      const cloudInput = async (avoid: string[]): Promise<{ said: string; ctx: ExpansionContext; note?: string }> => {
        if (config.cloud_context !== 'condensed') return { said: partnerSaid, ctx: context(avoid) };
        const said = scrub(partnerSaid, privateTerms(profile));
        const c = nanoReady ? await condense(profile.trim(), history) : null;
        const removed = said.removed + (c?.removedFromBrief ?? 0);
        const note = c
          ? `Condensed on this device by Gemini Nano in ${c.ms} ms: ${c.keptChars} characters of About me and earlier lines stayed here. Private words removed by code: ${removed}.`
          : `${nanoReady ? 'Condensing failed' : 'On-device model unavailable'}: sent no About me or earlier lines. Private words removed by code: ${removed}.`;
        return { said: said.text, ctx: { brief: c?.brief || undefined, avoid }, note };
      };
      void route(
        { slots: forSlots, mode, policy: config.cloud_policy, count: config.candidate_count, nanoReady, rejected: rejectedNow },
        {
          memory: (s) => findPhrases(phrases, s, MAX_SAVED),
          onDevice: async (s, avoid) => (await expandOnDevice(s, partnerSaid, context(avoid), config.candidate_count)).sentences,
          cloud: async (s, avoid, reason) => {
            const started = performance.now();
            const { said, ctx, note } = await cloudInput(avoid);
            try {
              const c = await expandInCloud(s, said, ctx, config.candidate_count);
              setCloudLog((log) =>
                appendCapped(log, {
                  at: Date.now(),
                  reason: CLOUD_REASON_TEXT[reason],
                  model: c.model,
                  prompt: c.prompt,
                  response: c.raw,
                  ms: c.ms,
                  onDevice: note,
                }),
              );
              return c.sentences;
            } catch (err) {
              setCloudLog((log) =>
                appendCapped(log, {
                  at: Date.now(),
                  reason: CLOUD_REASON_TEXT[reason],
                  model: config.cloud_model,
                  prompt: expansionPrompt(s, said, config.candidate_count, 'json', ctx),
                  onDevice: note,
                  response: '',
                  ms: Math.round(performance.now() - started),
                  error: errorText(err),
                }),
              );
              throw err;
            }
          },
        },
        (state) => {
          if (id === runId.current) setResult({ key, state });
        },
      );
    },
    [config, nanoReady, setCloudLog, condense],
  );

  // New input: saved phrases show at once; the models are asked after a short pause.
  useEffect(() => {
    setRejected([]);
    if (slots.length === 0) {
      runId.current++;
      setResult(null);
      return;
    }
    const timer = setTimeout(() => run(slots, []), DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // slots is fully described by slotKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotKey, mode, run]);

  const current = result?.key === slotKey ? result.state : null;
  const instantSaved: Candidate[] = findPhrases(phrases, slots, MAX_SAVED).map((text) => ({ text, source: 'saved' }));
  const shown = (current?.candidates ?? instantSaved).slice(0, MAX_KEY);

  function pick(c: Candidate) {
    speak(c.text, voice);
    setTurns((t) => [...t, { who: 'me', text: c.text }]);
    const now = Date.now();
    const next = recordPhrase(phrases, c.text, now);
    setPhrases(next);
    const changed = next.find((p) => p.lastUsed === now);
    if (syncRef.current && changed) syncRef.current.sync.savePhrase(syncRef.current.uid, changed).catch(() => {});
    setStats((s) => ({ typed: s.typed + typed.length + 1, full: s.full + c.text.length, picks: s.picks + 1 }));
    runId.current++;
    setResult(null);
    setRejected([]);
    setTyped('');
    inputRef.current?.focus();
  }

  function noneOfThese() {
    if (slots.length === 0) return;
    const next = [...rejected, ...shown.map((c) => c.text)];
    setRejected(next);
    run(slots, next);
    inputRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      const c = shown[Number(e.key) - 1];
      if (c) pick(c);
    } else if (e.key === '0') {
      e.preventDefault();
      noneOfThese();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[0]) pick(shown[0]);
    } else if (e.key === 'Escape') {
      setTyped('');
    }
  }

  function onScreenKey(key: ScreenKey) {
    setTyped((t) => applyKey(t, key));
    inputRef.current?.focus();
  }

  function addPartnerLine(e: FormEvent) {
    e.preventDefault();
    const text = partnerDraft.trim();
    if (!text) return;
    setTurns((t) => [...t, { who: 'them', text }]);
    setPartnerDraft('');
    inputRef.current?.focus();
  }

  // Must run inside the click handler: Chrome only starts the model download on a user gesture.
  function enableOnDevice() {
    setInitError('');
    try {
      initializeOnDevice((f) => setDownload(f))
        .then(() => refreshAvailability())
        .catch((err: unknown) => setInitError(errorText(err)));
    } catch (err) {
      setInitError(errorText(err));
    }
  }

  const savedShare = stats.full ? Math.max(0, 1 - stats.typed / stats.full) : null;
  const waiting = slots.length > 0 && !current;

  return (
    <DwellContext.Provider value={dwellMs}>
    <div className="app" style={{ zoom }}>
      <header className="app-head">
        <div>
          <h1>Initially</h1>
          <p className="muted">Type first letters. Spell one word if you like. Pick a sentence to speak it.</p>
        </div>
        <div className="mode" role="radiogroup" aria-label="Privacy mode">
          <button role="radio" aria-checked={mode === 'private'} className={mode === 'private' ? 'on' : ''} onClick={() => setMode('private')}>
            Private
            <small>AI never leaves this device</small>
          </button>
          <button role="radio" aria-checked={mode === 'hybrid'} className={mode === 'hybrid' ? 'on' : ''} onClick={() => setMode('hybrid')}>
            Hybrid
            <small>
              {config.cloud_policy === 'always'
                ? config.cloud_context === 'condensed'
                  ? 'cloud suggests; Nano condenses what it sees'
                  : 'cloud suggests, logged'
                : config.cloud_policy === 'no_keyword'
                  ? 'cloud helps when no word is spelled'
                  : 'cloud only when asked'}
            </small>
          </button>
        </div>
        <div className="readout" aria-live="polite">
          <strong>{savedShare === null ? '—' : `${Math.round(savedShare * 100)}%`}</strong>
          <small>
            keystrokes saved
            <br />
            {stats.picks ? `${stats.typed} keys for ${stats.full} letters` : 'this session'}
          </small>
        </div>
      </header>

      {!nanoReady && availability !== 'checking…' && (
        <div className="banner">
          {availability === 'downloadable' || availability === 'downloading' ? (
            <>
              The on-device model isn't ready yet. <button onClick={enableOnDevice}>Turn on on-device model</button>
              {download !== null && <span className="muted"> {Math.round(download * 100)}%</span>}
            </>
          ) : (
            <>
              Gemini Nano isn't available in this browser ({availability}), so Private mode can only use saved phrases. It runs in desktop Chrome
              on a computer with enough memory or a capable graphics card.{' '}
              {mode === 'private' ? (
                <button onClick={() => setMode('hybrid')}>Use Hybrid (cloud, every request logged)</button>
              ) : (
                'Hybrid mode is using the cloud model; every request is in the Cloud log.'
              )}
            </>
          )}
          {initError && <span className="bad"> {initError}</span>}
        </div>
      )}

      <section className="conversation" aria-label="Conversation">
        {turns.length === 0 && <p className="muted">The conversation appears here. Type what the other person says below, or start speaking.</p>}
        {turns.map((t, i) => (
          <p key={i} className={`turn ${t.who}`}>
            <span>{t.who === 'them' ? 'Them' : 'Me'}</span>
            {t.text}
          </p>
        ))}
        <form className="partner" onSubmit={addPartnerLine}>
          <input
            type="text"
            value={partnerDraft}
            onChange={(e) => setPartnerDraft(e.target.value)}
            placeholder="They said…"
            aria-label="What the other person said"
          />
          <button type="submit">Add</button>
          {turns.length > 0 && (
            <button type="button" onClick={() => setTurns([])}>
              Clear
            </button>
          )}
        </form>
      </section>

      <section className="typing">
        <input
          ref={inputRef}
          className="abbrev"
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value.toLowerCase())}
          onKeyDown={onKeyDown}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="iwtg home"
          aria-label="First letters, with an optional spelled-out word"
          aria-describedby="slot-help"
        />
        <div className="slots" aria-hidden="true">
          {slots.map((s, i) => (
            <span key={i} className={`slot ${s.kind}`}>
              {s.kind === 'initial' ? s.letter : s.word}
            </span>
          ))}
          <span className="next">
            {typed ? (spellingWord(typed) ? 'spelling a word · space to go back to initials' : 'initials · space to spell a word') : ''}
          </span>
        </div>
        <p id="slot-help" className="muted small">
          1–{MAX_KEY} or click to speak · Enter speaks the first · 0 for none of these · Esc clears
          {dwellMs > 0 && ` · rest the pointer ${(dwellMs / 1000).toFixed(1)} s to choose`}
        </p>
      </section>

      <section className="results">
        <ol className="candidates" aria-live="polite" aria-label="Suggestions">
          {shown.map((c, i) => (
            <li key={c.text}>
              <DwellButton className={`cand ${c.source}`} onActivate={() => pick(c)}>
                <span className="num">{i + 1}</span>
                <span className="text">{c.text}</span>
                <span className={`badge ${c.source}`}>{badge(c)}</span>
              </DwellButton>
            </li>
          ))}
        </ol>
        <div className="status" aria-live="polite">
          {waiting && <p className="muted">Waiting for a pause in typing…</p>}
          {current?.pending.map((s) => (
            <p key={s} className="muted">
              {s === 'on-device'
                ? 'On-device model is thinking…'
                : `Asking the cloud (${current.cloudReason ? CLOUD_REASON_TEXT[current.cloudReason] : ''})…`}
            </p>
          ))}
          {current?.notes.map((n) => (
            <p key={n} className="note">
              {n}
            </p>
          ))}
        </div>
        {slots.length > 0 && (mode === 'hybrid' || nanoReady) && (
          <DwellButton className="none" onActivate={noneOfThese} disabled={!current?.done}>
            <span className="num">0</span> None of these{mode === 'hybrid' ? ' (ask the cloud)' : ' (try again on-device)'}
          </DwellButton>
        )}
      </section>

      {showKeyboard && <Keyboard spelling={typed ? spellingWord(typed) : false} hasText={typed.length > 0} onKey={onScreenKey} />}

      <nav className="tabs" aria-label="Panels">
        {(
          [
            ['about', 'About me'],
            ['phrases', `Phrases (${phrases.length})`],
            ['log', `Cloud log (${cloudLog.length})`],
            ['settings', 'Settings'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} aria-pressed={panel === id} className={panel === id ? 'on' : ''} onClick={() => setPanel(panel === id ? null : id)}>
            {label}
          </button>
        ))}
        <button aria-pressed={showKeyboard} className={showKeyboard ? 'on' : ''} onClick={() => setShowKeyboard(!showKeyboard)}>
          Keyboard
        </button>
        <a href="#/eval" className="muted">
          Evaluation
        </a>
        <a href="#/probe" className="muted">
          Phase 0 probe
        </a>
      </nav>

      {panel === 'about' && (
        <section className="panel">
          <h2>About me</h2>
          <p className="muted">
            Both models read this to suggest sentences in your voice. It stays on this device, goes to the cloud model only with Hybrid requests,
            and to your account only if sync is on (Settings).
          </p>
          <textarea value={profile} onChange={(e) => setProfile(e.target.value)} rows={4} aria-label="About me" />
        </section>
      )}

      {panel === 'phrases' && (
        <section className="panel">
          <h2>Phrases</h2>
          <p className="muted">Everything you speak is saved here and matched by code, with no AI, so repeats are instant and private.</p>
          <ul className="phrase-list">
            {[...phrases]
              .sort((a, b) => b.uses - a.uses || b.lastUsed - a.lastUsed)
              .map((p) => (
                <li key={p.text}>
                  <span>{p.text}</span>
                  <span className="muted mono">{p.uses}×</span>
                  <button
                    onClick={() => {
                      setPhrases((list) => removePhrase(list, p.text));
                      if (syncRef.current) syncRef.current.sync.deletePhrase(syncRef.current.uid, p.text).catch(() => {});
                    }}
                    aria-label={`Remove ${p.text}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}

      {panel === 'log' && (
        <section className="panel">
          <h2>Cloud log</h2>
          <p className="muted">Every cloud request, exactly as sent. Private mode never adds to this list. Kept on this device only.</p>
          {cloudLog.length > 0 && <button onClick={() => setCloudLog([])}>Clear log</button>}
          {cloudLog.length === 0 && <p className="muted">Nothing has been sent to the cloud.</p>}
          {cloudLog.map((e) => (
            <details key={e.at} className="log-entry">
              <summary>
                {new Date(e.at).toLocaleTimeString()} · {e.reason} · {e.model} · {e.ms} ms{e.error ? ` · failed: ${e.error}` : ''}
              </summary>
              {e.onDevice && <p className="muted">{e.onDevice}</p>}
              <h3>Sent</h3>
              <pre>{e.prompt}</pre>
              <h3>Received</h3>
              <pre>{e.response || '(nothing)'}</pre>
            </details>
          ))}
        </section>
      )}

      {panel === 'settings' && (
        <section className="panel">
          <h2>Settings</h2>
          <label className="field">
            Voice
            <select value={voice} onChange={(e) => setVoice(e.target.value)}>
              <option value="">Default (local English voice)</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name}
                  {v.localService ? '' : ' (online)'}
                </option>
              ))}
            </select>
          </label>
          <div className="buttons">
            <button onClick={() => speak('This is how I sound.', voice)}>Test voice</button>
          </div>
          <h3>Access</h3>
          <label className="check">
            <input type="checkbox" checked={showKeyboard} onChange={(e) => setShowKeyboard(e.target.checked)} />
            Show the on-screen keyboard
          </label>
          <div className="fields">
            <label className="field">
              Dwell to choose (eye gaze, head pointer)
              <select value={dwellMs} onChange={(e) => setDwellMs(Number(e.target.value))}>
                {DWELL_CHOICES.map((ms) => (
                  <option key={ms} value={ms}>
                    {ms === 0 ? 'Off (click or tap)' : `${(ms / 1000).toFixed(1)} s`}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Text size
              <select value={textSize} onChange={(e) => setTextSize(e.target.value as TextSize)}>
                {TEXT_SIZES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <h3>Sync</h3>
          <label className="check">
            <input type="checkbox" checked={syncOn} onChange={(e) => setSyncOn(e.target.checked)} />
            Back up and sync my About me text and saved phrases (anonymous account, Firestore). Conversations are never stored.
          </label>
          {syncStatus && <p className="muted">{syncStatus}</p>}
          <h3>Remote Config ({configSource === 'remote' ? 'from Firebase' : 'built-in defaults'})</h3>
          <p className="muted mono">
            cloud_policy={config.cloud_policy} · cloud_context={config.cloud_context} · candidate_count={config.candidate_count} · history_turns={config.history_turns} ·
            cloud_model={config.cloud_model} · prompt_version={config.prompt_version}
          </p>
        </section>
      )}
    </div>
    </DwellContext.Provider>
  );
}
