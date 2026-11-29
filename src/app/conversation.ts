/** One line of the conversation: the other person (typed by them or a caregiver) or the user. */
export type Turn = { who: 'them' | 'me'; text: string };

/**
 * Splits the conversation into what the prompt needs: the other person's latest line, if they
 * spoke last, and up to `historyTurns` earlier lines labelled "Them:" or "Me:".
 */
export function promptContext(turns: Turn[], historyTurns: number): { partnerSaid: string; history: string[] } {
  const last = turns.at(-1);
  const partnerSaid = last?.who === 'them' ? last.text : '';
  const earlier = partnerSaid ? turns.slice(0, -1) : turns;
  const history = earlier
    .slice(Math.max(0, earlier.length - historyTurns))
    .map((t) => `${t.who === 'them' ? 'Them' : 'Me'}: ${t.text}`);
  return { partnerSaid, history };
}

/** Cloud log entry: what was sent, why, and what came back. Kept on this device only. */
export type CloudLogEntry = {
  at: number;
  reason: string;
  model: string;
  prompt: string;
  response: string;
  ms: number;
  error?: string;
  /** What happened on this device first (condensed mode): what stayed here and what code removed. */
  onDevice?: string;
};

export function appendCapped<T>(list: T[], item: T, max = 50): T[] {
  return [item, ...list].slice(0, max);
}
