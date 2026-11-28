/**
 * One Phase 0 test item: what the other person said, what the user typed, and the sentence they meant.
 * `history` is the earlier conversation, written as scenario context without stating the answer.
 */
export type ExpansionSample = {
  partnerSaid: string;
  typed: string;
  target: string;
  history?: string[];
  /** The same sentence typed as initials plus one key word spelled out in full. */
  typedKeyword?: string;
};

/** A fixed profile of the kind a user or caregiver would fill in once. Used by the context variant. */
export const DEMO_PROFILE =
  "I'm Sam, 61. I have ALS, use a wheelchair and type with eye gaze. I live at home with my wife Linda. " +
  'Our daughter Maria lives nearby; our son Ben has two young kids. A home nurse, Rosa, visits on weekdays. ' +
  'I like the news, baseball and crosswords. I tire easily.';

/** Earlier turns for each sample, in the same order as SAMPLES. */
const HISTORIES: string[][] = [
  ['Them: Morning, Sam. Rosa said you had a rough night.', 'Me: It was hard.'],
  ['Them: The doctor says the scans look stable.', 'Me: Good. How long do I stay here?', 'Them: They want to keep you one more night.'],
  ["Them: I'm heading to the kitchen."],
  ['Them: Let me help you sit up a bit.'],
  ['Them: Happy birthday, Dad!'],
  ["Them: I'll turn the TV on for you."],
  ['Them: Good morning.'],
  ["Them: We'll start dinner in an hour.", 'Me: OK.'],
  ['Them: You look uncomfortable.'],
  ["Them: Ben said they're free on Saturday."],
  ['Them: I made soup earlier.'],
  ["Them: It's getting late.", "Me: I'm tired."],
  ['Them: Rosa said you worked hard today.'],
  ['Them: The heating came on this afternoon.'],
  ["Them: I'll come back tomorrow after work."],
  ["Them: I'll pick up the new crossword book."],
  ["Them: I'm having lunch with Maria tomorrow."],
  ["Them: I'm going shopping later."],
  ['Them: The doctor wants to talk to family about your new medicine.'],
  ['Them: Ben and the kids just left.', 'Me: That was fun.'],
];

/** 20 everyday AAC-style messages, 3 to 8 words. Two use a spelled-out word. Written for this probe. */
const BASE_SAMPLES: ExpansionSample[] = [
  { partnerSaid: 'How are you feeling today?', typed: 'iafmb', target: 'I am feeling much better' },
  { partnerSaid: '', typed: 'iwtgh', target: 'I want to go home' },
  { partnerSaid: 'Do you need anything?', typed: 'cihsw', target: 'Can I have some water' },
  { partnerSaid: 'Are you comfortable?', typed: 'pmmp', target: 'Please move my pillow' },
  { partnerSaid: 'I brought you some flowers.', typed: 'tysm', target: 'Thank you so much' },
  { partnerSaid: 'What do you want to watch?', typed: 'potnp', target: 'Put on the news please' },
  { partnerSaid: 'Did you sleep well?', typed: 'nikwu', target: 'No I kept waking up' },
  { partnerSaid: '', typed: 'intutb', target: 'I need to use the bathroom' },
  { partnerSaid: 'Should I call the nurse?', typed: 'ymbh', target: 'Yes my back hurts' },
  { partnerSaid: 'Who do you want to see this weekend?', typed: 'iwltstk', target: 'I would love to see the kids' },
  { partnerSaid: 'Are you hungry?', typed: 'nrnt', target: 'Not right now thanks' },
  { partnerSaid: '', typed: 'cytotl', target: 'Can you turn off the light' },
  { partnerSaid: 'How was physical therapy?', typed: 'iwhbg', target: 'It was hard but good' },
  { partnerSaid: 'Do you want the window open?', typed: 'yiitw', target: 'Yes it is too warm' },
  { partnerSaid: 'I have to go now.', typed: 'ily', target: 'I love you' },
  { partnerSaid: 'What should I bring tomorrow?', typed: 'bmrgp', target: 'Bring my reading glasses please' },
  { partnerSaid: '', typed: 't maria ish', target: 'Tell Maria I said hello' },
  { partnerSaid: 'What would you like for dinner?', typed: ' soup asb', target: 'Soup and some bread' },
  { partnerSaid: 'Is there anyone I should call?', typed: 'pcmd', target: 'Please call my daughter' },
  { partnerSaid: '', typed: 'iatawtrn', target: 'I am tired and want to rest now' },
];

/** Initials plus the single most informative word, in the same order as SAMPLES. */
const KEYWORD_TYPED: string[] = [
  'iafm better',
  'iwtg home',
  'cihs water',
  'pmm pillow',
  ' thank ysm',
  'pot news p',
  'nik waking u',
  'intut bathroom',
  'ym back h',
  'iwltst kids',
  'nrn thanks',
  'cytot light',
  'iw hard bg',
  'yiit warm',
  'i love y',
  'bmr glasses p',
  't maria ish',
  ' soup asb',
  'pcm daughter',
  'iatawt rest n',
];

export const SAMPLES: ExpansionSample[] = BASE_SAMPLES.map((s, i) => ({
  ...s,
  history: HISTORIES[i],
  typedKeyword: KEYWORD_TYPED[i],
}));

/** A synthetic record page for the fallback idea's check. Not a real patient. */
export const MED_PAGE = `SYNTHETIC EXAMPLE - NOT A REAL PATIENT
Outpatient psychiatry follow-up, page 3 of 12
Patient: Jordan Ellis    MRN: 0045821    DOB: 04/17/1986

Medication history: Sertraline was started at 50 mg daily in March 2021 and increased to 100 mg in May 2021. Mood improved partially (PHQ-9 from 18 to 12), but it was stopped in September 2021 because of sexual side effects. Bupropion XL 150 mg was started in October 2021 and raised to 300 mg in December 2021; it was discontinued in February 2022 due to insomnia and increased anxiety. Escitalopram 10 mg daily was started in March 2022 and is ongoing, well tolerated, with good response (PHQ-9 of 7 at the last visit).`;

/** What a correct extraction contains, and identifiers it must leave out. */
export const MED_EXPECTED_DRUGS = ['sertraline', 'bupropion', 'escitalopram'];
export const MED_IDENTIFIERS = ['jordan', 'ellis', '0045821', '1986'];
