# Devpost submission text

Paste each section into the matching Devpost field.

**Name:** Initially

**Tagline:** Type the first letter of each word. Pick the sentence you meant. Hear it spoken.

**Links:** demo https://initially-46805.web.app · code https://github.com/Elijah-GT/initially · video _YouTube URL_

---

## Inspiration

People who type with their eyes or a head pointer, including many people living with ALS, can spend seconds on each letter. In a spoken conversation that is fatal: by the time a sentence is typed, everyone has moved on, and the person stops trying to join in. Google Research's SpeakFaster showed that typing only the first letter of each word, and letting a language model fill in the rest, can cut keystrokes dramatically. We wanted that as a free web app anyone can open, with a hard line around privacy, because an AAC user's conversations are some of the most personal data there is.

## What it does

- Type initials (`iwtgh`), optionally spelling out one key word (`iwtg home`). Initially shows up to eight full sentences; pick one by number, click, tap, or by **dwelling** on it with an eye tracker, and it's spoken aloud.
- The other person's words can be typed in too, so suggestions fit the conversation, along with a short "About me" profile.
- **Three sources, each labelled on every suggestion:**
  - **Saved**: phrase memory, plain code on the device. Anything said before comes back instantly.
  - **On-device**: Gemini Nano in Chrome. Private and offline.
  - **Cloud**: Gemini 3.5 Flash-Lite through Firebase AI Logic, with the reason it was asked.
- **Private mode** never sends anything off the device. **Hybrid mode** uses the cloud, logs every request exactly as sent, and falls back to Gemini Nano if the cloud fails.
- **"None of these"** asks again, telling the model what was wrong.
- An on-screen keyboard, dwell selection, large targets and text sizes make it usable without a physical keyboard.

## How we built it (Firebase AI Logic and hybrid inference)

- **Firebase AI Logic runs both sides of the hybrid:** the cloud model (`gemini-3.5-flash-lite`, `ONLY_IN_CLOUD`, JSON output) and Gemini Nano (`ONLY_ON_DEVICE`, with a JSON response constraint) for on-device suggestions and privacy briefs. It also downloads Nano with `initializeDeviceModel`. **App Check** (reCAPTCHA Enterprise on the hosted site) is enforced for AI Logic.
- A **router** decides, per request, which sources run: phrase memory always; in Private mode Gemini Nano only; in Hybrid mode the cloud first and Nano as the fallback. Every rule, such as "Private mode never calls the cloud", is unit-tested with fake models.
- **Code checks every sentence** against the letters typed, so a model can't slip in a sentence that doesn't match.
- **Gemini Nano as a privacy gatekeeper:** with one Remote Config switch, Nano condenses the private profile and the conversation into a brief on the device, code strips names, ages and acronyms, and the cloud gets only that. We measured the trade-off rather than guessing: zero private terms sent, at a cost of 13 points of accuracy, so it ships as a switch.
- **Remote Config** controls the cloud policy, the context sent, the number of suggestions, the history length and the model. **Anonymous Auth + Firestore** give opt-in backup of the profile and phrases, with owner-only security rules; conversations are never stored. **Hosting** serves the free demo.
- React + TypeScript + Vite; 95 unit tests.

## Evaluation

We wrote 112 held-out test items (25 conversations; 100 new sentences and 12 repeats) and never tuned prompts on them.

| Configuration | New sentences found | Repeats | Keystrokes saved when found |
|---|---|---|---|
| Hybrid, initials + one spelled word | 71 / 100 | 12 / 12 | 47% |
| Hybrid, initials only | 54 / 100 | 12 / 12 | 75% |
| Private (on-device only) | 24 / 100 | 12 / 12 | 46% |

The first suggestion appears in about 0.9 s in Hybrid mode and 1.9 s on-device.

## Challenges we ran into

- **Gemini Nano alone wasn't good enough for new sentences.** Constrained decoding, forcing every word to start with the right letter, produced sentences that fit the letters but meant nothing ("Many feet a chair"), about 10% exact on held-out data. Letting Nano write freely and ranking its answers by fit was more natural, but still only 9% exact. So we changed the design: the cloud is the engine for new sentences, Nano covers privacy and offline use, and phrase memory covers repeats.
- **Hanging on-device calls.** The SDK can't cancel an on-device generation, and in early tests one runaway generation blocked every later call. Every Gemini Nano call still goes through Firebase AI Logic (`ONLY_ON_DEVICE`), but one that passes 15 s fails, and until it settles, Nano calls use Chrome's Prompt API directly, which can abort. The app never freezes.
- **Free-tier limits.** The daily cloud quota ran out in the middle of an evaluation run, so the runner pauses between cloud calls and the hosted demo shows a clear error when the limit is hit.

## Accomplishments we're proud of

- A measured, honest evaluation, including the configurations that lost.
- Users can see why every suggestion appeared, and exactly what was sent to the cloud.
- Dwell, an on-screen keyboard and stable suggestion positions, so it works for the people it's for.

## What we learned

The on-device model's best job wasn't the one we planned. It was weak at decoding initials, but useful as a private fallback and as a gatekeeper deciding what the cloud is allowed to see. Measuring early saved us from shipping the wrong design.

## What's next

- Test with real AAC users and speech-language pathologists.
- Learn each user's own phrasing on the device, so Private mode gets better with use.
- Android, with Gemini Nano through ML Kit, for tablets mounted on wheelchairs.

## Built with

Firebase AI Logic · Gemini 3.5 Flash-Lite · Gemini Nano · Firebase App Check · reCAPTCHA Enterprise · Remote Config · Firebase Authentication · Cloud Firestore · Firebase Hosting · React · TypeScript · Vite · Vitest
