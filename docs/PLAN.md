# Initially: project plan (revised)

First approved 2026-11-27; revised 2026-11-28 after Phase 0 (see `docs/PHASE0.md`). Deadline: **Mon Nov 30, 2026, 2:00 pm PST**. Target submission: Mon Nov 30, 12:00 pm PST.

## What it is

People who type slowly (eye-gaze, switch or one-finger typists, such as people with ALS) type the first letter of each word, optionally spelling out one key word. Initially suggests full sentences, lets them pick one, and speaks it aloud.

Inspired by Google's SpeakFaster research (Cai et al., *Nature Communications* 15, 9449, 2024), which ran cloud-only on a fine-tuned 64B model; its authors name on-device models as future work. We don't claim to have invented initials expansion. **Pitch:** SpeakFaster's idea, made private, offline-capable and free through hybrid inference, with a visible choice between privacy and keystrokes.

## What Phase 0 showed (and why the design changed)

| On-device, Nano, graded by meaning | Result | Keystrokes saved |
|---|---|---|
| Initials only (`iwtgh`) | 3/20 | 75% |
| Initials + one word spelled (`iwtg home`) | 8/20, 1.4 s median | 52% |
| Cloud, initials only, with context (exact) | 11/20 | 75% |

Nano can't guess a whole sentence from initials alone, but one spelled word nearly triples its success. Constrained decoding (a JSON Schema `pattern` in `responseConstraint`) makes 100% of its candidates fit the initials. The design now gives each source the job it does well.

## Abbreviation format

Pieces separated by single spaces alternate between runs of initials and spelled-out words: `iwtgh`, `iwtg home`, `iwtg home n`, ` hi tm` (a leading space starts with a word). A candidate fits when its word count equals the slot count and each word starts with its initial or equals its spelled word.

## Three sources, one router

**Revised Nov 28, 11 am PST after the Phase 3 evaluation** (held-out set, see `docs/EVAL.md`): forced letter-by-letter Nano output was mostly nonsense (about 10% exact) and could hang; the cloud got about 59% exact. The design is now cloud-first in Hybrid mode.

| Order | Source | Runs when | Badge |
|---|---|---|---|
| 0 | **Phrase memory** (no AI): saved and previously spoken sentences whose initials and words fit | Always, instantly | Saved |
| 1 | **Cloud Gemini** (Firebase AI Logic): candidates checked to fit exactly | Hybrid mode, for every new input (`cloud_policy = always`) | Cloud, plus the reason |
| 2 | **Nano on-device** (Firebase AI Logic `ONLY_ON_DEVICE`, Prompt API safeguard): writes likely replies freely from the conversation, the spelled word and the letters; code ranks them by fit | Private mode, offline, or when the cloud fails | On-device |

- **Two modes, chosen by the user:**
  - **Private:** the cloud never runs. When nothing local fits, the app suggests "spell one word to narrow it down".
  - **Hybrid:** the cloud may run under the conditions above. The app shows live what each mode costs in keystrokes.
- Every candidate passes the code checker; misses are dropped.
- Every sentence the user speaks goes into phrase memory, so repeats become instant and local.
- **Cloud log:** every cloud call records the time, reason, model, exact text sent and response. It's stored locally and can be cleared.
- **SDK facts to handle:** `PREFER_ON_DEVICE` doesn't fall back when the on-device call throws, and the SDK can't cancel an on-device call (one runaway generation blocked every later call in the evaluation). So the router handles fallback itself, and Nano calls go through AI Logic's `ONLY_ON_DEVICE` mode with a 15 s limit; after a timeout, Nano calls use Chrome's Prompt API directly (real abort) until the runaway call settles. The cloud path stays on Firebase AI Logic with App Check.

## Firebase products

| Product | Use |
|---|---|
| AI Logic | Constrained on-device model per abbreviation shape; cloud model for escalation |
| App Check | Debug token in dev (working); reCAPTCHA Enterprise when hosted |
| Remote Config | `cloud_model` (`gemini-3.5-flash-lite`), `candidate_count` (5), `history_turns` (6), `cloud_policy` (`always`; also `no_keyword`, `on_request`), `prompt_version` (`v1`) |
| Auth | Anonymous, only when sync is turned on; optional Google sign-in later |
| Firestore | Opt-in sync (off by default, because the profile can hold health details): `users/{uid}` (`profile`, `updatedAt`) and `users/{uid}/phrases/{hash}` (`text`, `uses`, `lastUsed`). Owner-only rules with strict schemas, offline cache, Standard edition in nam5. Conversation text is never stored |
| Hosting | Free hosted demo |

## Interface

- **Conversation strip** with the other person's lines (typed by them or a caregiver) and Sam's spoken lines.
- **Large input box** that shows slots live: `i w t g [home]`. Space toggles between initials and spelling a word.
- **Candidates 1–5**, each with its badge and time. Pick by number key, click or dwell; Enter picks the first; 0 is **None of these**.
- **Mode switch** (Private / Hybrid) with a live "keystrokes saved" readout.
- **Panels:** About me (profile), Phrases, Cloud log, Settings (voice, dwell time, text size).
- **Speech:** `speechSynthesis`, preferring local voices.
- **Accessibility:** targets of 64 px or more, `aria-live` candidates, full keyboard use, high contrast, reduced motion.
- **Pages:** `#/probe` (Phase 0) and `#/eval`.

## Phases (PST, from Sat Nov 28, 9:30 am)

| # | When | Hours | Done when |
|---|---|---|---|
| 1 Core loop | Sat morning–afternoon | 6 | Typing with slots, phrase memory, Nano + cloud routing with badges and reasons, Private/Hybrid switch, speech; router unit-tested; Private mode makes no network AI calls |
| 2 Firebase extras | Sat evening | 5 | Auth, Firestore profile and phrases with rules, Remote Config driving `cloud_policy` and `candidate_count`, cloud log |
| 3 Evaluation | Sun morning | 3 | 100+ item test set run for Private and Hybrid: meaning-graded success, keystrokes saved, share handled locally, latency |
| 4 Polish and hosting | Sun afternoon | 6 | On-screen keyboard and dwell, visual polish, banner when Nano is missing, reCAPTCHA App Check, Hosting deploy |
| 5 Submission | Sun evening to Mon morning | 5 | README with diagram and numbers, public Apache-2.0 repo, video, Devpost text; submitted by Mon 12:00 pm PST |
| Buffer | spread | 3 | |

**Cut order if behind:** on-screen keyboard, dwell, Google sign-in, profile sync (keep it local), Stats detail. **Never cut:** the router with badges, Private/Hybrid with live keystroke numbers, App Check, Remote Config, evaluation numbers, video, README.

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Nano success stays near 40% for new sentences | High | Phrase memory and cloud cover it; the pitch is honest about it and measured |
| Users find spelling a word awkward | Medium | The slot display makes the mode obvious; Hybrid mode needs no spelled word |
| Offline: Firebase or App Check stalls the on-device path | Medium | Test in Phase 1; cloud parts load lazily |
| Judges don't have Nano | High | Hybrid falls back to the cloud with labels; the video shows on-device |
| Free-tier rate limits in evaluation | Medium | Throttle; run the cloud evaluation once; save results |
| Overclaiming impact | Medium | Claim measured keystrokes saved and success on our test set only; cite SpeakFaster as inspiration |
| Running out of time | High | Done-when gates; ordered cut list |

## Video outline (3 minutes or less)

0:00 every letter costs an eye-gaze typist seconds · 0:20 `iwtg home` resolves on-device and is spoken · 0:45 a repeat is instant from phrase memory · 1:05 `iwtgh` in Hybrid: the cloud fills in, and the log shows exactly what was sent · 1:30 Wi-Fi off, Private mode still works · 1:55 a live Remote Config change; profile sync · 2:20 evaluation chart: privacy versus keystrokes · 2:45 close.

## Ground rules

- Commit or push only when asked. Never commit `.env.local` or the App Check debug token.
- Dev server on port 5174 (`strictPort`).
