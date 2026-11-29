import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  Schema,
  type GenerativeModel,
  type LanguageModelMessage,
} from 'firebase/ai';
import type { Slot } from '../core/abbrev';
import { linesRegex, patternSchema, sentencePattern } from '../core/constraint';
import { getFirebaseApp } from '../firebase';
import { EXPAND_SYSTEM, JUDGE_SYSTEM, MEDFACTS_SYSTEM, REPLY_SYSTEM, fewShotMessages } from './prompts';

export type Mode = 'ONLY_ON_DEVICE' | 'PREFER_ON_DEVICE' | 'ONLY_IN_CLOUD';
export type Task = 'expand-plain' | 'expand-fewshot' | 'medfacts' | 'reply' | 'judge';

export const CLOUD_MODEL = 'gemini-3.5-flash-lite';

const TEXT_EN = [{ type: 'text' as const, languages: ['en'] }];

type TaskSpec = {
  system: string;
  examples: LanguageModelMessage[];
  /** JSON Schema for Chrome's responseConstraint (on-device). */
  deviceSchema: object;
  /** Firebase Schema for the cloud's responseSchema. */
  cloudSchema: Schema;
};

const SENTENCES_DEVICE = {
  type: 'object',
  properties: { sentences: { type: 'array', items: { type: 'string' } } },
  required: ['sentences'],
};
const SENTENCES_CLOUD = Schema.object({ properties: { sentences: Schema.array({ items: Schema.string() }) } });

const TRIAL_FIELDS = ['drug', 'dose', 'start', 'stop', 'reason_stopped', 'response'] as const;
const TRIALS_DEVICE = {
  type: 'object',
  properties: {
    trials: {
      type: 'array',
      items: {
        type: 'object',
        properties: Object.fromEntries(TRIAL_FIELDS.map((f) => [f, { type: 'string' }])),
        required: [...TRIAL_FIELDS],
      },
    },
  },
  required: ['trials'],
};
const TRIALS_CLOUD = Schema.object({
  properties: {
    trials: Schema.array({
      items: Schema.object({ properties: Object.fromEntries(TRIAL_FIELDS.map((f) => [f, Schema.string()])) }),
    }),
  },
});

const JUDGE_DEVICE = { type: 'object', properties: { match: { type: 'integer' } }, required: ['match'] };
const JUDGE_CLOUD = Schema.object({ properties: { match: Schema.integer() } });

function specFor(task: Task): TaskSpec {
  switch (task) {
    case 'expand-plain':
      return { system: EXPAND_SYSTEM, examples: [], deviceSchema: SENTENCES_DEVICE, cloudSchema: SENTENCES_CLOUD };
    case 'expand-fewshot':
      return { system: EXPAND_SYSTEM, examples: fewShotMessages(), deviceSchema: SENTENCES_DEVICE, cloudSchema: SENTENCES_CLOUD };
    case 'reply':
      return { system: REPLY_SYSTEM, examples: [], deviceSchema: SENTENCES_DEVICE, cloudSchema: SENTENCES_CLOUD };
    case 'medfacts':
      return { system: MEDFACTS_SYSTEM, examples: [], deviceSchema: TRIALS_DEVICE, cloudSchema: TRIALS_CLOUD };
    case 'judge':
      return { system: JUDGE_SYSTEM, examples: [], deviceSchema: JUDGE_DEVICE, cloudSchema: JUDGE_CLOUD };
  }
}

const models = new Map<string, GenerativeModel>();

function build(key: string, mode: Mode, spec: TaskSpec, cloudJson: boolean): GenerativeModel {
  const existing = models.get(key);
  if (existing) return existing;

  const ai = getAI(getFirebaseApp(), { backend: new GoogleAIBackend() });
  const model = getGenerativeModel(ai, {
    mode: InferenceMode[mode],
    onDeviceParams: {
      createOptions: {
        expectedInputs: TEXT_EN,
        expectedOutputs: TEXT_EN,
        initialPrompts: [{ role: 'system', content: [{ type: 'text', value: spec.system }] }, ...spec.examples],
      },
      promptOptions: { responseConstraint: spec.deviceSchema },
    },
    inCloudParams: {
      model: CLOUD_MODEL,
      systemInstruction: spec.system,
      ...(cloudJson && { generationConfig: { responseMimeType: 'application/json', responseSchema: spec.cloudSchema } }),
    },
  });
  models.set(key, model);
  return model;
}

/**
 * One GenerativeModel per task and inference mode: the mode, prompts and output schemas are all
 * fixed when the model object is created.
 */
export function getModel(task: Task, mode: Mode): GenerativeModel {
  return build(`${task}:${mode}`, mode, specFor(task), true);
}

/**
 * A Firebase AI Logic model that runs only on the device (Gemini Nano in Chrome), with its own
 * system prompt and output schema. Cached by `key`, so each distinct prompt setup is built once.
 */
export function getOnDeviceModel(key: string, system: string, deviceSchema: object): GenerativeModel {
  const spec: TaskSpec = { system, examples: [], deviceSchema, cloudSchema: SENTENCES_CLOUD };
  return build(`device:${key}`, 'ONLY_ON_DEVICE', spec, false);
}

/** 'expand-context' is the JSON-pattern constraint used with a profile and conversation history in the prompt. */
export type ConstrainedKind = 'expand-pattern' | 'expand-regex' | 'expand-context';

/**
 * A model whose on-device output is constrained to sentences that fit these exact slots.
 * The constraint is fixed per model object, so there is one per abbreviation shape.
 * 'expand-pattern' uses a JSON Schema "pattern"; 'expand-regex' passes a RegExp for plain lines.
 */
export function getConstrainedModel(kind: ConstrainedKind, slots: Slot[], mode: Mode): GenerativeModel {
  const deviceSchema = kind === 'expand-regex' ? linesRegex(slots) : patternSchema(slots);
  const spec: TaskSpec = { system: EXPAND_SYSTEM, examples: [], deviceSchema, cloudSchema: SENTENCES_CLOUD };
  return build(`${kind}:${mode}:${sentencePattern(slots)}`, mode, spec, kind !== 'expand-regex');
}
