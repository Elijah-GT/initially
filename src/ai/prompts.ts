import type { LanguageModelMessage } from 'firebase/ai';
import { formatSlots, parseAbbreviation, type Slot } from '../core/abbrev';

export const EXPAND_SYSTEM = [
  'You help someone who types very slowly, for example with eye gaze, keep up in conversation.',
  'They type only the first letter of each word, and sometimes spell out a whole word.',
  'Suggest the full sentences they most likely mean, in natural everyday spoken English, as the person typing would say them.',
].join(' ');

/** The per-request prompt: context, then one explicit rule per word, then the output format. */
export type ExpansionContext = {
  profile?: string;
  history?: string[];
  /** Sentences the user already turned down ("None of these"). */
  avoid?: string[];
  /** Condensed mode: a short summary written on this device, sent instead of the profile and history. */
  brief?: string;
};

export const CONDENSE_SYSTEM =
  'You write short, private-safe briefs that help a typing aid guess what someone will say next. You never include names, ages, numbers, diagnoses, medications, places or other identifying details.';

/**
 * On-device only: condenses the profile and the conversation so far into a brief for the cloud.
 * The cloud then never sees the profile or earlier lines. Code also scrubs the result (privacy.ts).
 */
export function condensePrompt(profile: string, history: string[]): string {
  return [
    ...(profile ? ['About the person typing:', profile] : []),
    ...(history.length ? ['The conversation so far:', ...history] : ['The conversation has not started yet.']),
    '',
    'Write a brief of at most 3 short sentences that would help guess what the person typing says next.',
    'Be concrete: say who they are talking with (by role), the exact topic and the things already mentioned (for example: "Talking with the nurse about breathing and pain." or "Watching the baseball game with family; snacks came up."), and likes or habits that fit.',
    'Refer to people by role only (wife, daughter, son, nurse, friend). Leave out every name, age, number, diagnosis, medication, place and other identifying detail.',
    'Reply with JSON only, like {"brief": "..."}.',
  ].join('\n');
}

export function expansionPrompt(
  slots: Slot[],
  partnerSaid: string,
  count = 5,
  format: 'json' | 'lines' = 'json',
  context: ExpansionContext = {},
): string {
  const said = partnerSaid.trim();
  const background = [
    ...(context.brief ? [`What is going on: ${context.brief}`] : []),
    ...(context.profile ? [`About the person typing: ${context.profile}`] : []),
    ...(context.history?.length ? ['Earlier in this conversation:', ...context.history] : []),
  ];
  const rules = slots.map((slot, i) =>
    slot.kind === 'initial' ? `Word ${i + 1} starts with "${slot.letter}"` : `Word ${i + 1} is "${slot.word}"`,
  );
  return [
    ...background,
    lastTurnLine(said, !!context.history?.length),
    `They typed: ${formatSlots(slots)}`,
    `That means exactly ${slots.length} words:`,
    ...rules,
    `Write ${count} different sentences they might mean. Every sentence must have exactly ${slots.length} words, following the rules above in order.`,
    ...(context.avoid?.length ? [`They did not mean any of these: ${context.avoid.map((s) => `"${s}"`).join('; ')}. Suggest different ones.`] : []),
    format === 'json' ? 'Reply with JSON only, like {"sentences": ["...", "..."]}.' : 'Reply with one sentence per line and nothing else.',
  ].join('\n');
}

/** Describes whose turn it is, without claiming silence when there is earlier conversation. */
function lastTurnLine(said: string, hasHistory: boolean): string {
  if (said) return `The other person just said: "${said}"`;
  return hasHistory ? 'Now the person typing speaks next.' : 'Nobody has spoken yet. This starts the conversation.';
}

export const ON_DEVICE_SYSTEM = [
  'You help someone who types very slowly, for example with eye gaze, keep up in conversation.',
  'You predict what they want to say next, in natural everyday spoken English, in their own voice.',
].join(' ');

/**
 * On-device prompt: Nano writes likely replies freely, guided by the letters and the spelled word,
 * instead of being forced letter by letter (the evaluation showed forced output was mostly nonsense).
 * Code then ranks the replies by how well they fit.
 */
export function onDevicePrompt(slots: Slot[], partnerSaid: string, count: number, context: ExpansionContext = {}): string {
  const spelled = slots.filter((s) => s.kind === 'word').map((s) => (s.kind === 'word' ? `"${s.word}"` : ''));
  return [
    ...(context.profile ? [`About the person typing: ${context.profile}`] : []),
    ...(context.history?.length ? ['Earlier in this conversation:', ...context.history] : []),
    lastTurnLine(partnerSaid.trim(), !!context.history?.length),
    `They want to say ${slots.length} words${spelled.length ? `, including ${spelled.join(' and ')}` : ''}. The words start with these letters, in order: ${formatSlots(slots)}.`,
    ...(context.avoid?.length ? [`They did not mean any of these: ${context.avoid.map((s) => `"${s}"`).join('; ')}.`] : []),
    `Write ${count} different short replies they most likely mean. Reply with JSON only, like {"sentences": ["...", "..."]}.`,
  ].join('\n');
}

export const REPLY_SYSTEM = [
  'You help someone who types very slowly, for example with eye gaze, keep up in conversation.',
  'You predict what they most likely want to say next, in natural everyday spoken English, in their own voice.',
].join(' ');

/** Reply prediction with no typed input: only the profile, the conversation and the last thing said. */
export function replyPrompt(partnerSaid: string, count = 5, context: ExpansionContext = {}): string {
  return [
    ...(context.profile ? [`About the person typing: ${context.profile}`] : []),
    ...(context.history?.length ? ['Earlier in this conversation:', ...context.history] : []),
    lastTurnLine(partnerSaid.trim(), !!context.history?.length),
    `Write the ${count} different things the person typing most likely wants to say next. Keep each one short, under 9 words, in the first person.`,
    'Reply with JSON only, like {"sentences": ["...", "..."]}.',
  ].join('\n');
}

export type FewShotExample = { partnerSaid: string; typed: string; sentences: string[] };

/** Worked examples for the few-shot variant. A unit test checks that every sentence fits its abbreviation. */
export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    partnerSaid: 'Are you cold?',
    typed: 'ymfac',
    sentences: ['Yes my feet are cold', 'Yes my fingers are cold', 'Yes my feet are chilly', 'Yes my fingers are chilly'],
  },
  {
    partnerSaid: '',
    typed: 'cyc mom',
    sentences: ['Can you call mom', 'Could you call mom', 'Can you contact mom', 'Could you collect mom'],
  },
  {
    partnerSaid: 'What do you need?',
    typed: 'inmrg',
    sentences: ['I need my reading glasses', 'I need my right glove', 'I need my red gown'],
  },
];

/** The examples as alternating user/assistant turns for the on-device session's initialPrompts. */
export function fewShotMessages(): LanguageModelMessage[] {
  return FEW_SHOT_EXAMPLES.flatMap((ex) => [
    {
      role: 'user' as const,
      content: [{ type: 'text' as const, value: expansionPrompt(parseAbbreviation(ex.typed), ex.partnerSaid, ex.sentences.length) }],
    },
    {
      role: 'assistant' as const,
      content: [{ type: 'text' as const, value: JSON.stringify({ sentences: ex.sentences }) }],
    },
  ]);
}

export const JUDGE_SYSTEM =
  'You grade suggestions from a typing aid. Decide whether a suggestion would serve the speaker just as well as the sentence they meant: same request, answer or feeling. Small wording differences are fine; a different meaning, person, object or time is not.';

/** Evaluation only: asks which candidate, if any, means the same as the intended sentence. */
export function judgePrompt(target: string, candidates: string[]): string {
  return [
    `The speaker meant: "${target}"`,
    'Suggestions:',
    ...candidates.map((c, i) => `${i + 1}. ${c}`),
    'Which suggestion means the same thing? Reply with JSON only, like {"match": 2}, or {"match": 0} if none does.',
  ].join('\n');
}

export const MEDFACTS_SYSTEM =
  'You extract medication trials from psychiatric records as structured facts. Never output names, record numbers or other identifiers.';

export function medFactsPrompt(page: string): string {
  return [
    'List every medication trial on this record page.',
    'For each one give: drug, highest dose mentioned, start, stop ("ongoing" if still taking), reason stopped, and response. Use "unknown" when the page does not say.',
    'Do not include patient names, record numbers or other identifiers.',
    '',
    'Page:',
    page,
    '',
    'Reply with JSON only, like {"trials": [{"drug": "...", "dose": "...", "start": "...", "stop": "...", "reason_stopped": "...", "response": "..."}]}.',
  ].join('\n');
}
