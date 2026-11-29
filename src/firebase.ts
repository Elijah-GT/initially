import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

// Each value is read as import.meta.env.X, so Vite inlines only these (never the whole env object).
const CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const REQUIRED = {
  VITE_FIREBASE_API_KEY: CONFIG.apiKey,
  VITE_FIREBASE_AUTH_DOMAIN: CONFIG.authDomain,
  VITE_FIREBASE_PROJECT_ID: CONFIG.projectId,
  VITE_FIREBASE_APP_ID: CONFIG.appId,
};

/** Config keys that are still empty in .env.local. */
export const missingConfig: string[] = Object.entries(REQUIRED)
  .filter(([, value]) => !value)
  .map(([key]) => key);

export const projectId = CONFIG.projectId ?? '';

let app: FirebaseApp | null = null;

/** Initializes Firebase and App Check once. Throws if .env.local is incomplete. */
export function getFirebaseApp(): FirebaseApp {
  if (app) return app;
  if (missingConfig.length > 0) {
    throw new Error(`Missing Firebase config in .env.local: ${missingConfig.join(', ')}`);
  }

  app = initializeApp(CONFIG);

  // Read import.meta.env directly here (not through `env`), so Vite replaces DEV with false in a
  // production build and drops this branch and the debug token from the bundle entirely.
  if (import.meta.env.DEV) {
    // Debug provider for localhost. On first run the SDK prints a token to the console;
    // register it under App Check > Apps > Manage debug tokens. Never ship this in a build.
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  }

  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY || 'debug-only-placeholder'),
    isTokenAutoRefreshEnabled: true,
  });

  return app;
}
