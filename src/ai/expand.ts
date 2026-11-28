import type { Slot } from '../core/abbrev';
import { parseCandidates } from '../core/candidates';
import { CLOUD_MODEL, getConstrainedModel, getModel } from './models';
import { expansionPrompt, type ExpansionContext } from './prompts';

/** One model call, with everything the cloud log needs to show exactly what was sent and received. */
export type ModelCall = { sentences: string[]; source: string; model: string; prompt: string; raw: string; ms: number };

async function call(model: ReturnType<typeof getModel>, modelName: string, prompt: string): Promise<ModelCall> {
  const started = performance.now();
  const { response } = await model.generateContent(prompt);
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
 * Gemini Nano in Chrome, constrained by a JSON Schema pattern so every sentence fits the slots,
 * with the profile and recent conversation in the prompt. Never falls back to the cloud by itself.
 */
export function expandOnDevice(slots: Slot[], partnerSaid: string, context: ExpansionContext, count: number): Promise<ModelCall> {
  const model = getConstrainedModel('expand-context', slots, 'ONLY_ON_DEVICE');
  return call(model, 'gemini-nano (Chrome)', expansionPrompt(slots, partnerSaid, count, 'json', context));
}

/** Cloud Gemini through Firebase AI Logic and App Check. The router calls this only in Hybrid mode. */
export function expandInCloud(slots: Slot[], partnerSaid: string, context: ExpansionContext, count: number): Promise<ModelCall> {
  return call(getModel('expand-plain', 'ONLY_IN_CLOUD'), CLOUD_MODEL, expansionPrompt(slots, partnerSaid, count, 'json', context));
}

/**
 * Starts Chrome's model download if needed. Must be called from a click handler:
 * Chrome only starts the download on a user gesture.
 */
export function initializeOnDevice(onProgress: (fraction: number) => void): Promise<void> {
  return getModel('expand-plain', 'ONLY_ON_DEVICE').initializeDeviceModel(onProgress);
}
