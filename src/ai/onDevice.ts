import { TimeoutError, withTimeout } from './timeout';

/** Which path answered: Firebase AI Logic's on-device mode, or Chrome's Prompt API directly. */
export type OnDeviceVia = 'firebase-ai-logic' | 'prompt-api';

export type OnDeviceRequest = { key: string; system: string; prompt: string; schema: object; timeoutMs: number };

export type OnDeviceDeps = {
  /** One on-device call through the Firebase AI Logic SDK (InferenceMode.ONLY_ON_DEVICE). Cannot be cancelled. */
  sdk: (req: OnDeviceRequest) => Promise<string>;
  /** The same call through Chrome's Prompt API, with a real abort after `timeoutMs`. */
  direct: (req: OnDeviceRequest) => Promise<string>;
};

/**
 * Gemini Nano calls go through Firebase AI Logic first. The SDK cannot cancel an on-device call, so a
 * call that runs past the time limit fails, and later calls use Chrome's Prompt API directly (which can
 * abort) until the runaway call settles. An SDK error is retried once on the direct path.
 */
export function createOnDeviceCaller(deps: OnDeviceDeps) {
  let stuck: Promise<unknown> | null = null;

  return async function callOnDevice(req: OnDeviceRequest): Promise<{ raw: string; via: OnDeviceVia }> {
    if (!stuck) {
      const call = deps.sdk(req);
      try {
        return { raw: await withTimeout(call, req.timeoutMs, 'on-device model'), via: 'firebase-ai-logic' };
      } catch (err) {
        if (err instanceof TimeoutError) {
          const settled = call.then(
            () => undefined,
            () => undefined,
          );
          stuck = settled;
          void settled.then(() => {
            if (stuck === settled) stuck = null;
          });
          throw err;
        }
        // Anything else (for example an SDK availability check): try the direct path once.
      }
    }
    return { raw: await deps.direct(req), via: 'prompt-api' };
  };
}
