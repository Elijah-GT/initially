# Phase 0 results

Run 2026-11-27, 10:45 pm PST, in desktop Chrome 158 on the RTX 3090 machine. Project `initially-46805`, cloud model `gemini-3.5-flash-lite`. Prompt API status: `available` (Gemini Nano was already downloaded).

## Verdict: NO-GO on criterion (b)

| Check | Result |
|---|---|
| (a) On-device call answers with `on_device` | **Pass** |
| (b) Nano's top 5 contains the intended sentence for at least 8 of 20 | **Fail: 3 of 20** (plain prompt); 1 of 20 with few-shot |
| (c) Median on-device time of 2.5 s or less | **Pass: 1.16 s** |
| (d) Cloud call through App Check | **Pass** (after registering the debug token) |

## Batch results (20 abbreviations)

| Prompt | Mode | Hits | First choice right | Candidates that fit the initials | Median |
|---|---|---|---|---|---|
| Plain | On-device | 3/20 | 1/20 | 29% | 1,163 ms |
| Few-shot | On-device | 1/20 | 1/20 | 27% | 1,197 ms |
| Plain | Cloud | 9/20 | 9/20 | 86% | 1,416 ms |

## What it shows

- **Nano can't reliably follow letter-by-letter constraints.** Only about 29% of its candidates even had the right initials, so the checker throws most of them away. Worked examples made it worse.
- **The cloud model is better but far from good:** 9 of 20, and when it was right, it was always the first choice.
- **Speed is fine:** about 1.2 s on-device, about 1.4 s in the cloud. The first call of each kind was slower (9.8 s on-device, 6.4 s in the cloud), which looks like a cold start.

## Fallback idea: medication facts from a record page (on-device)

4.8 s. All 3 trials found (sertraline, bupropion, escitalopram) with start, stop, reason stopped and response. **No identifiers leaked** (name, record number and birth year were all absent from the output).

One miss: it gave the starting dose instead of the highest dose for sertraline (50 mg, not 100 mg) and bupropion (150 mg, not 300 mg). Better prompting or a separate dose-change field should fix that.

## Rescue attempt: constrained decoding (11:00 pm PST)

Chrome honours both constraint styles: a JSON Schema `pattern` and a raw `RegExp` in `responseConstraint`.

| Prompt | Mode | Hits | First choice right | Fit the initials | Median |
|---|---|---|---|---|---|
| Constrained: JSON pattern | On-device | 3/20 | 1/20 | 100% | 1,309 ms |
| Constrained: regex lines | On-device | 2/20 | 2/20 | 100% | 1,058 ms |

Every candidate now fits, but Nano still guesses the wrong sentence ("I want tea, good help" for `iwtgh`). The bottleneck is its sense of what someone would plausibly say, not the letter constraint. Still NO-GO on (b).

## Last attempt: profile + conversation history, graded by meaning (11:15 pm PST)

Added a fixed user profile and 1–3 earlier turns per item, kept the JSON-pattern constraint, and let the user tick rows where any candidate means the same as the target.

| Mode | Exact | 1 word off | Means the same (user-graded) | Median |
|---|---|---|---|---|
| On-device | 3/20 | 4/20 | **3/20** | 1,347 ms |
| Cloud (earlier run, exact only) | 11/20 | — | — | 1,003 ms |

Context helped the cloud (9 → 11) but not Nano (3 → 3).

## Redesign test: initials plus one spelled word (Nov 28, 9:05 am PST)

Same 20 sentences, each typed with its most telling word written out (`iwtg home`, `pcm daughter`). Constrained + profile + history, on-device, graded by meaning.

| Input | Exact | 1 word off | Means the same (graded) | First choice exact | Median | Keystrokes saved vs. typing in full |
|---|---|---|---|---|---|---|
| Initials only | 3/20 | 4/20 | 3/20 | 3/20 | 1,347 ms | 75% |
| **Initials + one word** | **7/20** | **9/20** | **8/20** | **5/20** | **1,411 ms** | **52%** |

One spelled word nearly triples Nano's success. That meets the original Phase 0 bar (8 of 20) but misses the 10 of 20 set for this redesign test.

## Earlier decision (superseded by the redesign test)

**Switch to the medication timeline.** The agreed rule was: under 8 of 20 on-device after the context test means switching, with no further rescue attempts. Nano's on-device medication extraction passed (3/3 trials, no identifiers leaked, about 4.8 s).
