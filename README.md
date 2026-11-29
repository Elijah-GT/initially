# Initially

**Type the first letter of each word. Pick the sentence you meant. Hear it spoken.**

Initially is a typing aid for people who type very slowly, such as eye-gaze, head-pointer or switch users (for example, people living with ALS). Every letter can cost them seconds, so a conversation leaves them behind. With Initially they type only initials, `iwtgh`, and choose from full sentences: *"I want to go home."*

It is a hybrid AI app built on **Firebase AI Logic**: Gemini in the cloud, Gemini Nano on the device, and a plain-code phrase memory, with the user deciding how much ever leaves the device.

- **Live demo:** https://initially-46805.web.app (desktop Chrome; Hybrid mode works in any browser, Private mode needs Gemini Nano)
- **Video:** _link added at submission_
- **Built for** #BuildHybridAI 2026

## How it works

```mermaid
flowchart LR
    U["User types initials<br/>iwtg home"] --> P["Parse into slots<br/>i · w · t · g · [home]"]
    P --> M["Phrase memory<br/>(plain code, instant)"]
    P --> R{"Mode"}
    R -- Private --> N["Gemini Nano<br/>on this device"]
    R -- Hybrid --> C["Gemini 3.5 Flash-Lite<br/>Firebase AI Logic + App Check"]
    C -- "fails or finds nothing" --> N
    M --> V["Code check: does each sentence<br/>fit the letters?"]
    N --> V
    C --> V
    V --> S["Up to 8 suggestions, each badged<br/>Saved · On-device · Cloud + reason"]
    S --> T["Pick by number, click, tap or dwell<br/>→ spoken aloud, saved to phrase memory"]
    C -. "every request" .-> L["Cloud log:<br/>exact text sent and received"]
```

1. **Phrase memory** matches everything the user has said before, by code, with no AI and no network. Repeats appear instantly.
2. **Private mode**: only Gemini Nano runs, on the device. Nothing is sent anywhere. The router has a unit test for this rule.
3. **Hybrid mode**: the cloud model expands the initials, and Gemini Nano is the fallback if the cloud fails or finds nothing. Every cloud request is shown in the **Cloud log** exactly as sent.
4. **Every suggestion is checked by code** against the letters typed. Each one carries a badge saying where it came from and, for the cloud, why the cloud was asked.
5. **"None of these"** (key `0`) asks again, telling the model which sentences were wrong.

### What the on-device model does

Gemini Nano serves two jobs:

- **Private and offline suggestions.** In Private mode, or when the network or cloud fails, Nano writes likely replies from the profile and the conversation, and code ranks them by how well they fit the letters.
- **Privacy gatekeeper (optional).** With Remote Config `cloud_context = condensed`, Nano turns the user's profile and the earlier conversation into a short brief on the device. Code then removes names, ages and acronyms from it. The cloud gets the brief instead of the profile, so private details never leave the device. The evaluation measured the cost: 0 private terms sent, against 13 points of exact accuracy. That is why it's a switch, not the default.

## Results

Measured on 112 held-out items (25 conversations, 100 unique sentences plus 12 repeats), written for this evaluation and never used to tune prompts. Full method in [docs/EVAL.md](docs/EVAL.md).

| Configuration | New sentences found | Exact only | Repeats found | First suggestion (median) | Keystrokes saved when found |
|---|---|---|---|---|---|
| **Hybrid · initials + one spelled word** | **71 / 100** | 59 / 100 | 12 / 12 | 0.87 s | 47% |
| **Hybrid · initials only** | **54 / 100** | 44 / 100 | 12 / 12 | 0.86 s | **75%** |
| **Private · initials + one word** (on-device only) | **24 / 100** | 9 / 100 | 12 / 12 | 1.85 s | 46% |

- "Found" means the intended sentence was among the suggestions, exactly or with the same meaning (judged by a separate cloud call).
- Repeats come back instantly and on-device in every mode, from phrase memory.
- The Private row was measured with Nano called through Chrome's Prompt API. Re-run with Nano through Firebase AI Logic's on-device mode, it scored 10 / 100 exact (from 9), with a 2.5 s median first suggestion and no hangs in 112 calls.
- Honest read: the cloud is the engine for new sentences; Gemini Nano alone finds about a quarter of them. Private mode is fully private but weaker, and says so.

## Firebase

| Product | How Initially uses it |
|---|---|
| **AI Logic** | Hybrid inference: cloud expansion with `gemini-3.5-flash-lite` (`ONLY_IN_CLOUD`), and Gemini Nano suggestions and privacy briefs (`ONLY_ON_DEVICE`); downloads Nano with `initializeDeviceModel` (`src/ai/models.ts`, `src/ai/expand.ts`) |
| **App Check** | reCAPTCHA Enterprise on the hosted site, debug token in development; enforced for AI Logic |
| **Remote Config** | `cloud_policy`, `cloud_context`, `candidate_count`, `history_turns`, `cloud_model`, `prompt_version`, updated live |
| **Authentication** | Anonymous sign-in, only when the user turns sync on |
| **Firestore** | Opt-in backup of the profile and saved phrases, owner-only rules with strict schemas; conversations are never stored |
| **Hosting** | The free hosted demo |

**Both sides of the hybrid run through Firebase AI Logic.** Cloud calls use `InferenceMode.ONLY_IN_CLOUD`; Gemini Nano calls (suggestions and the privacy brief) use `InferenceMode.ONLY_ON_DEVICE` with a JSON response constraint. The router, not the SDK's `PREFER_ON_DEVICE`, decides between them, because each mode has its own rules (Private never reaches the cloud; Hybrid falls back to Nano). One safeguard sits underneath: the SDK cannot cancel an on-device call, and in testing a runaway generation blocked later calls. So a Nano call that passes 15 s fails, and until it settles, Nano calls go through Chrome's Prompt API directly, which can abort (`src/ai/onDevice.ts`, unit-tested).

## Accessibility

- Large targets (64 px suggestions and keys), full keyboard use, `aria-live` suggestions, high contrast, reduced motion.
- **On-screen keyboard** placed under the suggestions, so the eyes don't travel far.
- **Dwell to choose** (0.6 to 2 s) for eye trackers and head pointers: rest on a key or a sentence and a bar fills, then it's chosen.
- **Text size** setting, and a choice of local voices for speech.
- Suggestions never move once shown, so the target doesn't jump under the user's gaze.

## Run it locally

Requirements: Node 22 or later, desktop Chrome with Gemini Nano for the on-device path, and a Firebase project with AI Logic (Gemini Developer API).

```bash
npm install
cp .env.example .env.local   # fill in your Firebase web app config
npm run dev                  # http://localhost:5174
npm test                     # 95 unit tests
```

Step-by-step Firebase setup (AI Logic, App Check debug token, Chrome's Gemini Nano flag) is in [docs/SETUP.md](docs/SETUP.md). Deploy the Remote Config template with `firebase deploy --only remoteconfig`, and the site with `npm run build && firebase deploy --only hosting`.

Pages: `/` is the app, `#/eval` runs the evaluation, `#/probe` is the Phase 0 feasibility probe.

## Code layout

| Path | What's there |
|---|---|
| `src/core/` | Pure logic, all unit-tested: abbreviation parsing, phrase memory, the three-source router, fit checks, privacy scrubbing |
| `src/ai/` | Prompts, the cloud model (AI Logic), the on-device model (AI Logic, with a Prompt API safeguard), context condensing |
| `src/cloud/` | Remote Config, anonymous Auth and Firestore sync |
| `src/app/` | The interface: conversation, typing, suggestions, keyboard, dwell, speech |
| `src/eval/` | The 112-item evaluation set and runner |
| `docs/` | Plan, Phase 0 results, evaluation, setup |

## Limits

- One synthetic user and one test set, written by us. Real users' sentences will differ.
- Gemini Nano needs desktop Chrome on a capable computer; elsewhere, Private mode can only use saved phrases.
- The hosted demo runs on Firebase's free tier, which has a daily limit on cloud requests.

## Credits

Inspired by Google Research's SpeakFaster work on abbreviation expansion for eye-gaze typists. All code, prompts and test data here are original.

## License

[Apache 2.0](LICENSE)
