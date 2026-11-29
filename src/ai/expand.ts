import type { Slot } from '../core/abbrev';
import { parseCandidates } from '../core/candidates';
import { CALL_TIMEOUT_MS, withTimeout } from './timeout';
import { CLOUD_MODEL, getModel, getOnDeviceModel } from './models';
import { promptNano } from './nano';
import { createOnDeviceCaller } from './onDevice';
import { ON_DEVICE_SYSTEM, expansionPrompt, judgePrompt, onDevicePrompt, type ExpansionContext } from './prompts';

/** JSON shape for free on-device replies: a short, bounded list of short sentences. */
const freeSchema = (count: number) => ({
  type: 'object',
  properties: { sentences: { type: 'array', minItems: 1, maxItems: count, items: { type: 'string', maxLength: 100 } } },
  required: ['sentences'],
});

/** One model call, with everything the cloud log needs to show exactly what was sent and received. */
export type ModelCall = { sentences: string[]; source: string; model: string; prompt: string; raw: string; ms: number };

export { CALL_TIMEOUT_MS, withTimeout } from './timeout';

/**
 * Every Gemini Nano call: through Firebase AI Logic's on-device mode first, with Chrome's Prompt API
 * as the fallback when an SDK call runs away or fails (see onDevice.ts).
 */
export const callOnDevice = createOnDeviceCaller({
  sdk: async ({ key, system, prompt, schema }) => (await getOnDeviceModel(key, system, schema).generateContent(prompt)).response.text(),
  direct: ({ system, prompt, schema, timeoutMs }) => promptNano(system, prompt, schema, timeoutMs),
});

async function call(model: ReturnType<typeof getModel>, modelName: string, prompt: string): Promise<ModelCall> {
  const started = performance.now();
  const { response } = await withTimeout(model.generateContent(prompt), CALL_TIMEOUT_MS, modelName);
  const raw = response.text();
  return {
    sentences: parseCandidates(raw),
    source: String(response.inferenceSource ?? 'unknown'),
    model: modelName,
    prompt,
    raw,
    ms: Math.round(performance.now() - started),
  };
}

/**
 * Gemini Nano in Chrome writes likely replies freely, with the profile and recent conversation in the
 * prompt; the router ranks them by fit. Runs through Firebase AI Logic (ONLY_ON_DEVICE), with the
 * Prompt API as a fallback. Never falls back to the cloud by itself.
 */
export async function expandOnDevice(slots: Slot[], partnerSaid: string, context: ExpansionContext, count: number): Promise<ModelCall> {
  // Ask for a few extra; the router ranks them by fit and keeps the best `count`.
  const asked = count + 3;
  const prompt = onDevicePrompt(slots, partnerSaid, asked, context);
  const started = performance.now();
  const { raw, via } = await callOnDevice({
    key: `expand:${asked}`,
    system: ON_DEVICE_SYSTEM,
    prompt,
    schema: freeSchema(asked),
    timeoutMs: CALL_TIMEOUT_MS,
  });
  // Nano sometimes runs words together ("minutespongedmentlessly"); such sentences are dropped.
  const sentences = parseCandidates(raw).filter((s) => s.split(/\s+/).every((w) => w.replace(/[^a-z']/gi, '').length <= 15));
  return { sentences, source: `on_device via ${via}`, model: 'gemini-nano (Chrome)', prompt, raw, ms: Math.round(performance.now() - started) };
}

/** Cloud Gemini through Firebase AI Logic and App Check. The router calls this only in Hybrid mode. */
export function expandInCloud(slots: Slot[], partnerSaid: string, context: ExpansionContext, count: number): Promise<ModelCall> {
  return call(getModel('expand-plain', 'ONLY_IN_CLOUD'), CLOUD_MODEL, expansionPrompt(slots, partnerSaid, count, 'json', context));
}

/**
 * Evaluation only: asks the cloud model which candidate, if any, means the same as the intended
 * sentence. Returns the candidate's index or null. Sends only synthetic test sentences.
 */
export async function judgeInCloud(target: string, candidates: string[]): Promise<number | null> {
  const { response } = await withTimeout(
    getModel('judge', 'ONLY_IN_CLOUD').generateContent(judgePrompt(target, candidates)),
    CALL_TIMEOUT_MS,
    'judge',
  );
  const text = response.text().trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const match = Number((JSON.parse(text) as { match?: unknown }).match);
  return Number.isInteger(match) && match >= 1 && match <= candidates.length ? match - 1 : null;
}

/**
 * Starts Chrome's model download if needed. Must be called from a click handler:
 * Chrome only starts the download on a user gesture.
 */
export function initializeOnDevice(onProgress: (fraction: number) => void): Promise<void> {
  return getModel('expand-plain', 'ONLY_ON_DEVICE').initializeDeviceModel(onProgress);
}
