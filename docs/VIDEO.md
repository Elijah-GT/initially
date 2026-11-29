# Demo video: script and shot list

Target: about 2:45, public on YouTube, English captions (upload the narration below as the caption file, or let YouTube auto-caption and correct it). Record the browser window at 1920×1080 in desktop Chrome with Gemini Nano available, text size **Large**.

## Before recording

1. Open https://initially-46805.web.app (or `npm run dev` for localhost). Settings: **Clear log**, text size Large, a clear local voice.
2. Phrases panel: remove everything except the starters, so "Saved" results in the video are honest.
3. About me: keep the demo profile (Sam, 61, ALS, eye gaze, wife Linda, nurse Rosa).
4. Rehearse each typed line once **off camera** and check the result appears. The cloud is not deterministic; if a line misses, use one from the backup list. Then remove the rehearsed phrases again, or they become "repeats".
5. Free-tier limit: each typed line costs one cloud request. A full take uses about 10.

## Script

| Time | On screen | Narration |
|---|---|---|
| 0:00 | Title card: "Initially". Then the app, empty. | People who type with their eyes, like many living with ALS, spend seconds on every letter. By the time they've typed a sentence, the conversation has moved on. |
| 0:15 | Type **iwtgh** slowly; the slots show i · w · t · g · h. | Initially lets them type just the first letter of each word. |
| 0:22 | Mode is **Hybrid**. Suggestions arrive with purple **Cloud · Hybrid mode** badges; press **1**; it's spoken. | Gemini in the cloud, through Firebase AI Logic, turns the initials into sentences. Pick one, and it's spoken aloud. Six keys instead of eighteen. |
| 0:40 | Partner line: type "Are you in any pain?" → **Add**. Type **yml hurt**; pick "Yes, my legs hurt." | The person they're talking with can type what they said, so suggestions fit the conversation. Spelling one word, like "hurt", makes the right answer far more likely. |
| 1:00 | Open **Cloud log**, expand the last entry: the exact prompt and response. | Every cloud request is logged exactly as sent. Nothing is hidden. |
| 1:15 | Type **iwtgh** again: "I want to go home." appears instantly with a blue **Saved** badge. | Anything said before comes back instantly from phrase memory. That's plain code on the device: no AI, no network. |
| 1:30 | Switch to **Private**. Turn Wi-Fi off (show the icon). Type **ina blanket** → green **On-device** suggestions. | In Private mode, AI never leaves the device. Gemini Nano runs right in Chrome, even with Wi-Fi off. It's less accurate than the cloud, and the app says so. |
| 1:55 | Wi-Fi back on. Click **Keyboard**; Settings → dwell **1.0 s**. Rest the pointer on keys; the blue bar fills; letters appear. Rest on a suggestion; it's spoken. | For eye-gaze and head-pointer users, everything works by dwelling: look at a key or a sentence and it's chosen. |
| 2:15 | Firebase console → Remote Config: change `cloud_context` to `condensed`, publish. Reload the app: the Hybrid label reads "Nano condenses what it sees". Type a line, then show its Cloud log entry: the on-device note, and no profile in what was sent. | Remote Config changes behaviour without a new release. In condensed mode, Gemini Nano summarizes the private profile on the device and code strips names and ages, so the cloud never sees them. |
| 2:35 | The results table from the README. | On 100 new test sentences, Hybrid found 71, and with initials alone it saves three quarters of the keystrokes. Repeats are found every time. |
| 2:45 | URL card: initially-46805.web.app · github.com/Elijah-GT/initially | Initially. Type less, say more. |

After recording: set `cloud_context` back to `full` in Remote Config.

## Backup lines (typed → intended sentence)

| Typed | Intended | Partner line first |
|---|---|---|
| `cyc linda` | Can you call Linda? | — |
| `ina blanket` | I need a blanket. | "Are you warm enough?" |
| `ytwag game` | Yes, that was a great game. | "Did you watch the game last night?" |
| `iavt` | I am very tired. | "How are you feeling?" |
| `cihsw` | Can I have some water? | — |
