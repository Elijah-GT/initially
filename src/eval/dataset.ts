import { sentenceWords } from '../core/verify';

/**
 * Phase 3 evaluation set: 25 short conversations, 100 unique sentences, plus 12 repeats of earlier
 * sentences (people who use AAC say many things more than once). Written for this evaluation and
 * held out from prompt development: none of the Phase 0 sentences appear here.
 * `key` is the single word a user would spell out; the rest is typed as first letters.
 */
export type EvalTurn = { them: string; me: string; key: string };
export type Scenario = { title: string; turns: EvalTurn[] };

export const SCENARIOS: Scenario[] = [
  {
    title: 'Morning routine',
    turns: [
      { them: 'Good morning, Sam. How did you sleep?', me: 'I slept pretty well last night', key: 'slept' },
      { them: 'Do you want breakfast now?', me: 'Yes, some oatmeal please', key: 'oatmeal' },
      { them: 'With brown sugar?', me: 'Just a little bit', key: 'little' },
      { them: 'Coffee or tea?', me: 'Coffee with milk please', key: 'coffee' },
    ],
  },
  {
    title: 'Nurse visit',
    turns: [
      { them: "Hi Sam, it's Rosa. How's your breathing today?", me: 'Breathing is a bit harder today', key: 'breathing' },
      { them: 'Any pain?', me: 'My left shoulder aches', key: 'shoulder' },
      { them: "I'll check your oxygen.", me: 'Thank you, Rosa', key: 'rosa' },
      { them: "Ninety-four percent. That's okay.", me: 'Good, I was worried', key: 'worried' },
    ],
  },
  {
    title: 'Baseball',
    turns: [
      { them: 'The game starts at seven.', me: 'Can we watch it together', key: 'watch' },
      { them: 'Who do you think wins?', me: 'I think the Giants win tonight', key: 'giants' },
      { them: 'Want snacks during the game?', me: 'Some popcorn would be great', key: 'popcorn' },
      { them: 'They just scored!', me: 'That was a great hit', key: 'hit' },
    ],
  },
  {
    title: 'Maria visits',
    turns: [
      { them: 'Hi Dad, I brought you some soup.', me: 'That smells wonderful, thank you', key: 'smells' },
      { them: 'How has Mom been?', me: 'She is tired but okay', key: 'tired' },
      { them: 'Should I stay for dinner?', me: 'Please stay, we miss you', key: 'stay' },
      { them: "I'll come back Sunday.", me: 'Drive safely, I love you', key: 'drive' },
    ],
  },
  {
    title: 'Doctor appointment',
    turns: [
      { them: 'The doctor will see you now.', me: 'Can Linda come in too', key: 'linda' },
      { them: 'Any new symptoms since last time?', me: 'I choke more when I eat', key: 'choke' },
      { them: 'We could try a thicker diet.', me: 'I am willing to try that', key: 'willing' },
      { them: 'Any questions for me?', me: 'How fast is this progressing', key: 'progressing' },
    ],
  },
  {
    title: 'Getting comfortable',
    turns: [
      { them: 'You look uncomfortable.', me: 'Please raise the head of the bed', key: 'raise' },
      { them: 'Is that better?', me: 'A little higher please', key: 'higher' },
      { them: 'Anything else?', me: 'My feet are cold', key: 'feet' },
      { them: "I'll get a blanket.", me: 'The blue one please', key: 'blue' },
    ],
  },
  {
    title: 'Crossword',
    turns: [
      { them: 'Want to do the crossword?', me: 'Yes, read me the first clue', key: 'clue' },
      { them: 'Seven letters, a large body of water.', me: 'Is it Pacific', key: 'pacific' },
      { them: 'That fits!', me: 'Read the next one please', key: 'next' },
      { them: 'Do you want a break?', me: "No, let's keep going", key: 'keep' },
    ],
  },
  {
    title: 'Grandkids coming',
    turns: [
      { them: 'Ben is bringing the kids Saturday.', me: 'I cannot wait to see them', key: 'wait' },
      { them: 'What should they bring?', me: 'Ask them to bring their drawings', key: 'drawings' },
      { them: 'Jack wants to show you his soccer trophy.', me: 'Tell Jack I am so proud', key: 'proud' },
      { them: "They'll stay for lunch.", me: "Let's order pizza for everyone", key: 'pizza' },
    ],
  },
  {
    title: 'Bedtime',
    turns: [
      { them: 'Ready for bed?', me: 'Not yet, ten more minutes', key: 'minutes' },
      { them: 'Do you need your medicine?', me: 'Yes, my evening pills please', key: 'pills' },
      { them: 'Lights off?', me: 'Leave the small lamp on', key: 'lamp' },
      { them: 'Good night, Sam.', me: 'Good night, sleep well', key: 'night' },
    ],
  },
  {
    title: 'Linda goes shopping',
    turns: [
      { them: "I'm going to the store.", me: 'Can you get more yogurt', key: 'yogurt' },
      { them: 'Anything else?', me: 'Some bananas too please', key: 'bananas' },
      { them: "I'll be back in an hour.", me: 'Take your time, I am fine', key: 'fine' },
      { them: "I'm home.", me: 'How was the traffic', key: 'traffic' },
    ],
  },
  {
    title: 'A hard day',
    turns: [
      { them: 'You seem quiet today.', me: 'I feel a bit down', key: 'down' },
      { them: 'Do you want to talk about it?', me: 'I miss going for walks', key: 'walks' },
      { them: 'We could go outside in the wheelchair.', me: 'I would really like that', key: 'really' },
      { them: "Let's go after lunch.", me: 'Thank you for doing this', key: 'doing' },
    ],
  },
  {
    title: 'Phone call with Ben',
    turns: [
      { them: 'Ben is on the phone.', me: 'Put him on speaker please', key: 'speaker' },
      { them: 'Hi Dad, how are you?', me: 'Doing okay, how is work', key: 'work' },
      { them: 'Busy, but good.', me: "Don't work too hard", key: 'hard' },
      { them: 'Talk soon, Dad.', me: 'Give the kids a hug', key: 'hug' },
    ],
  },
  {
    title: 'Physical therapy',
    turns: [
      { them: 'Ready for your exercises?', me: 'Can we start in five minutes', key: 'five' },
      { them: "Let's stretch your arms.", me: 'Go slowly with my right arm', key: 'slowly' },
      { them: 'Does that hurt?', me: 'It pulls a little', key: 'pulls' },
      { them: 'Great work today.', me: 'That was easier than last week', key: 'easier' },
    ],
  },
  {
    title: 'News and TV',
    turns: [
      { them: 'Did you see the news?', me: 'Yes, the election coverage', key: 'election' },
      { them: 'Want me to change the channel?', me: 'Put on the weather channel', key: 'weather' },
      { them: 'It might snow tomorrow.', me: 'Make sure the heat is on', key: 'heat' },
      { them: 'Volume okay?', me: 'Turn it up a little', key: 'turn' },
    ],
  },
  {
    title: 'Personal care',
    turns: [
      { them: 'Time for a shower?', me: 'Can we do it tomorrow', key: 'tomorrow' },
      { them: 'How about a shave?', me: 'Yes, my beard itches', key: 'beard' },
      { them: 'Want your teeth brushed?', me: 'Yes please, and mouthwash', key: 'mouthwash' },
      { them: 'All done.', me: 'I feel much fresher now', key: 'fresher' },
    ],
  },
  {
    title: 'Equipment',
    turns: [
      { them: 'Your eye tracker looks off.', me: 'Please recalibrate the eye tracker', key: 'recalibrate' },
      { them: 'Is it working now?', me: 'Yes, much better now', key: 'better' },
      { them: 'The battery is low.', me: 'Plug in the charger please', key: 'charger' },
      { them: 'Anything else?', me: 'Clean the screen please', key: 'screen' },
    ],
  },
  {
    title: 'A friend visits',
    turns: [
      { them: 'Your friend Tom is here.', me: 'Tom, it is good to see you', key: 'tom' },
      { them: 'How are you holding up?', me: 'Some days are better than others', key: 'days' },
      { them: 'Remember our fishing trips?', me: 'Best days of my life', key: 'best' },
      { them: 'We should plan something.', me: 'Bring photos next time', key: 'photos' },
    ],
  },
  {
    title: 'Lunch',
    turns: [
      { them: 'What do you want for lunch?', me: 'A grilled cheese sandwich', key: 'cheese' },
      { them: 'Cut small?', me: 'Yes, very small pieces please', key: 'pieces' },
      { them: 'Something to drink?', me: 'Water with a straw', key: 'straw' },
      { them: 'Done eating?', me: 'I am full, thank you', key: 'full' },
    ],
  },
  {
    title: 'Coughing',
    turns: [
      { them: "You're coughing a lot.", me: 'I need suction please', key: 'suction' },
      { them: 'Better?', me: 'Yes, I can breathe now', key: 'breathe' },
      { them: 'Should I call the doctor?', me: 'Not now, maybe tomorrow', key: 'maybe' },
      { them: 'Let me know if it changes.', me: 'I will, I promise', key: 'promise' },
    ],
  },
  {
    title: 'Planning ahead',
    turns: [
      { them: 'The lawyer called about the will.', me: 'Ask her to come Thursday', key: 'thursday' },
      { them: 'Should Maria be there?', me: 'Yes, both kids should come', key: 'kids' },
      { them: 'Anything you want to add?', me: 'Leave my watch to Ben', key: 'watch' },
      { them: "I'll write that down.", me: 'Thank you for handling this', key: 'handling' },
    ],
  },
  {
    title: 'Music',
    turns: [
      { them: 'Want some music?', me: 'Play some old jazz', key: 'jazz' },
      { them: 'This one?', me: 'Yes, I love this song', key: 'song' },
      { them: 'Louder?', me: 'Just a bit louder', key: 'louder' },
      { them: 'Want to keep listening?', me: 'Play the whole album please', key: 'album' },
    ],
  },
  {
    title: 'Sunny day',
    turns: [
      { them: "It's sunny outside.", me: 'Open the curtains please', key: 'curtains' },
      { them: 'Want to sit on the porch?', me: 'Yes, for half an hour', key: 'half' },
      { them: "Here's your hat.", me: 'Thanks, the sun is bright', key: 'sun' },
      { them: 'Ready to go in?', me: 'A few more minutes please', key: 'few' },
    ],
  },
  {
    title: 'The plumber',
    turns: [
      { them: 'The plumber is coming at two.', me: 'Show him the kitchen sink', key: 'sink' },
      { them: 'He says it needs a new part.', me: 'How much will it cost', key: 'cost' },
      { them: 'About two hundred dollars.', me: 'Okay, go ahead with it', key: 'ahead' },
      { them: "He'll finish today.", me: 'Good, thank you for arranging it', key: 'arranging' },
    ],
  },
  {
    title: 'Hospital stay',
    turns: [
      { them: 'The nurse says you can go home tomorrow.', me: 'Finally, I miss my own bed', key: 'bed' },
      { them: 'Do you want anything from home?', me: 'Bring my phone charger', key: 'phone' },
      { them: 'Who should pick you up?', me: 'Maria can drive me', key: 'maria' },
      { them: "The food here isn't great.", me: 'I would love real coffee', key: 'coffee' },
    ],
  },
  {
    title: 'Family',
    turns: [
      { them: "We're all here for you, Dad.", me: 'I know, it means everything', key: 'everything' },
      { them: 'Is there anything you want to do this summer?', me: 'See the ocean one more time', key: 'ocean' },
      { them: "Let's plan a trip.", me: 'Only if everyone comes', key: 'everyone' },
      { them: 'Of course.', me: 'You make me so happy', key: 'happy' },
    ],
  },
  // Later days: sentences said before, in fresh conversations. These measure phrase memory.
  {
    title: 'Another morning (repeats)',
    turns: [
      { them: 'Breakfast time. Do you want breakfast now?', me: 'Yes, some oatmeal please', key: 'oatmeal' },
      { them: 'Coffee or tea?', me: 'Coffee with milk please', key: 'coffee' },
      { them: 'You look uncomfortable.', me: 'Please raise the head of the bed', key: 'raise' },
      { them: 'Anything else?', me: 'My feet are cold', key: 'feet' },
    ],
  },
  {
    title: 'Another night (repeats)',
    turns: [
      { them: 'Ready for bed?', me: 'Not yet, ten more minutes', key: 'minutes' },
      { them: 'Do you need your medicine?', me: 'Yes, my evening pills please', key: 'pills' },
      { them: "You're coughing a lot.", me: 'I need suction please', key: 'suction' },
      { them: 'Good night, Sam.', me: 'Good night, sleep well', key: 'night' },
    ],
  },
  {
    title: 'Another afternoon (repeats)',
    turns: [
      { them: 'Something to drink?', me: 'Water with a straw', key: 'straw' },
      { them: 'Ben is on the phone.', me: 'Put him on speaker please', key: 'speaker' },
      { them: 'Want some music?', me: 'Play some old jazz', key: 'jazz' },
      { them: 'Your eye tracker looks off.', me: 'Please recalibrate the eye tracker', key: 'recalibrate' },
    ],
  },
];

export type EvalItem = {
  id: string;
  scenario: string;
  /** Earlier lines of this conversation, "Them: ..." / "Me: ...". */
  history: string[];
  partnerSaid: string;
  target: string;
  keyword: string;
  /** Initials only, e.g. "iwtgh". */
  typedInitials: string;
  /** Initials plus the key word spelled out, e.g. "iwtg home". */
  typedKeyword: string;
  /** True when the same sentence came up earlier in the set. */
  repeat: boolean;
};

const bare = (w: string) => w.replace(/'/g, '');

/**
 * What the user types for a sentence with one word spelled out, in the app's format: runs of
 * first letters and the spelled word, separated by single spaces ("iwtg home", " soup asb").
 */
export function abbreviate(target: string, keyword: string): string {
  const words = sentenceWords(target);
  const at = words.findIndex((w) => bare(w) === bare(keyword.toLowerCase()));
  if (at < 0) throw new Error(`Key word "${keyword}" is not in "${target}"`);
  const before = words.slice(0, at).map((w) => w[0]).join('');
  const after = words.slice(at + 1).map((w) => w[0]).join('');
  return `${before} ${words[at]}${after ? ` ${after}` : ''}`;
}

export function initialsOnly(target: string): string {
  return sentenceWords(target)
    .map((w) => w[0])
    .join('');
}

/** Flattens the scenarios into test items, each with the conversation so far as history. */
export function buildItems(scenarios: Scenario[] = SCENARIOS, historyTurns = 6): EvalItem[] {
  const seen = new Set<string>();
  const items: EvalItem[] = [];
  scenarios.forEach((s, si) => {
    const lines: string[] = [];
    s.turns.forEach((t, ti) => {
      const key = t.me.toLowerCase();
      items.push({
        id: `${si + 1}.${ti + 1}`,
        scenario: s.title,
        history: lines.slice(-historyTurns),
        partnerSaid: t.them,
        target: t.me,
        keyword: t.key,
        typedInitials: initialsOnly(t.me),
        typedKeyword: abbreviate(t.me, t.key),
        repeat: seen.has(key),
      });
      seen.add(key);
      lines.push(`Them: ${t.them}`, `Me: ${t.me}`);
    });
  });
  return items;
}
