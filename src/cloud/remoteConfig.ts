import { activate, fetchAndActivate, getAll, getRemoteConfig, onConfigUpdate, type RemoteConfig } from 'firebase/remote-config';
import { DEFAULT_CONFIG, parseConfig, type AppConfig } from '../config';
import { getFirebaseApp } from '../firebase';

let rc: RemoteConfig | null = null;

function remoteConfig(): RemoteConfig {
  if (rc) return rc;
  rc = getRemoteConfig(getFirebaseApp());
  // Short in development so console edits show up quickly; real-time updates cover the rest.
  rc.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 3_600_000;
  rc.defaultConfig = Object.fromEntries(Object.entries(DEFAULT_CONFIG).map(([k, v]) => [k, String(v)]));
  return rc;
}

function current(): AppConfig {
  const values = getAll(remoteConfig());
  return parseConfig(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.asString()])));
}

/**
 * Fetches settings, then keeps them live: `onChange` runs with the activated values now and after
 * every console publish. Offline or on error the in-app defaults stay in force.
 * Returns a function that stops listening.
 */
export function watchConfig(onChange: (config: AppConfig, source: 'remote' | 'default') => void): () => void {
  let stop = () => {};
  try {
    const instance = remoteConfig();
    fetchAndActivate(instance)
      .then(() => onChange(current(), 'remote'))
      .catch(() => onChange(current(), 'default'));
    stop = onConfigUpdate(instance, {
      next: () => {
        void activate(instance).then(() => onChange(current(), 'remote'));
      },
      error: () => {},
      complete: () => {},
    });
  } catch {
    onChange(DEFAULT_CONFIG, 'default');
  }
  return () => stop();
}
