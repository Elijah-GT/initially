import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

const env = import.meta.env;

const REQUIRED = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

/** Config keys that are still empty in .env.local. */
export const missingConfig: string[] = REQUIRED.filter((key) => !env[key]);

export const projectId = env.VITE_FIREBASE_PROJECT_ID ?? '';

let app: FirebaseApp | null = null;

/** Initializes Firebase and App Check once. Throws if .env.local is incomplete. */
export function getFirebaseApp(): FirebaseApp {
  if (app) return app;
  if (missingConfig.length > 0) {
    throw new Error(`Missing Firebase config in .env.local: ${missingConfig.join(', ')}`);
  }

  app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  });

  if (env.DEV) {
    // Debug provider for localhost. On first run the SDK prints a token to the console;
    // register it under App Check > Apps > Manage debug tokens. Never ship this in a build.
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      env.VITE_APPCHECK_DEBUG_TOKEN || true;
  }

  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY || 'debug-only-placeholder'),
    isTokenAutoRefreshEnabled: true,
  });

  return app;
}
