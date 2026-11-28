# Phase 0 setup

About 15 minutes, plus the model download. Do these in your real desktop Chrome, not the Claude app's browser pane.

## 1. Firebase project and web app

1. Open https://console.firebase.google.com and choose **Create a project**. Any name works (for example `initially-hybrid`). Google Analytics isn't needed.
2. On the project overview, click the **Web** icon (`</>`), register an app called `Initially web`, and skip Hosting for now.
3. Copy the `firebaseConfig` values it shows.
4. In `C:\Users\Owner\Claude_Code\Initially`, copy `.env.example` to `.env.local` and fill in:

   | firebaseConfig key | `.env.local` key |
   |---|---|
   | `apiKey` | `VITE_FIREBASE_API_KEY` |
   | `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN` |
   | `projectId` | `VITE_FIREBASE_PROJECT_ID` |
   | `storageBucket` | `VITE_FIREBASE_STORAGE_BUCKET` |
   | `messagingSenderId` | `VITE_FIREBASE_MESSAGING_SENDER_ID` |
   | `appId` | `VITE_FIREBASE_APP_ID` |

   `.env.local` is gitignored. Vite notices the change and restarts the dev server by itself.

## 2. Firebase AI Logic

5. In the console, go to **AI Services → AI Logic → Get started** and choose the **Gemini Developer API**. No billing is needed for text. This also turns on App Check enforcement for AI Logic.

## 3. App Check debug token (needed for cloud calls)

6. Open http://localhost:5174 in Chrome, open DevTools (F12) → **Console**, and click **Cloud only** in step 4 of the probe. Firebase starts on that first click and prints a line like `App Check debug token: …`. The first cloud call fails until the token is registered.
7. In the console, go to **Security → App Check → Apps**, open the ⋮ menu on the web app, choose **Manage debug tokens**, and add the token. If the ⋮ menu isn't offered, register **reCAPTCHA Enterprise** for the app first; Phase 4 needs it for hosting anyway.
8. Click **Cloud only** again. It should report `in_cloud`.

Never commit or share the debug token. To pin it, put it in `.env.local` as `VITE_APPCHECK_DEBUG_TOKEN`.

## 4. Chrome's on-device model

9. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to **Enabled**, and relaunch Chrome.
10. In the probe, step 2 should now say `downloadable`, `downloading` or `available`. If it says `no-api`, the flag didn't take; if `unavailable`, Chrome thinks this machine can't run the model.
11. Click **Initialize on-device model** in step 3 and wait for the download to finish. It runs once per Chrome profile and can take several minutes.

## 5. Run the probe

12. Step 4: click **On-device only**. A row with `on_device` means criterion (a) passes. Then **Cloud only** for (d).
13. Step 5: run the batch with **Plain prompt** on-device, then again with **Few-shot**. A cloud batch for comparison is optional; it takes about 80 seconds.
14. Step 6: click **Extract on-device** to check the fallback idea.
15. Step 7: click **Copy results as JSON** and paste it into the chat. The results go into `docs/PHASE0.md`.

**GO** means all four checks pass: an on-device answer, at least 8 of 20 hits, a median of 2.5 s or less, and a working cloud call.
