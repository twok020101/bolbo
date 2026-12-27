/**
 * When each word of a sentence is said. Sarvam sends the sound without any times, so they come from the sound itself:
 * the voice rests where the sentence has a comma or an end, and between two rests longer words take longer.
 */

/** A word, with a sign that stands alone behind it, such as a dash. */
const WORD = /\S+(?:\s+[^\p{L}\p{N}\s]+(?=\s|$))*/gu;

/** Each word of a sentence, and the number of its first letter. */
export const wordsOf = (text: string): { text: string; from: number }[] =>
  [...text.matchAll(WORD)].map(({ 0: word, index }) => ({ text: word, from: index }));

/** In seconds. */
type Rest = { from: number; to: number };
export type Heard = Rest & { rests: Rest[] };

/** The sound is looked at in pieces this long, and it rests when it is silent for so long. In seconds. */
const [STEP, SHORTEST] = [0.02, 0.12];
/** Of the loudness of a loud piece. */
const SILENT = 0.05;

/** From the first sound to the last one, and where it rests between them. */
export function heardIn(samples: Float32Array, rate: number): Heard {
  const step = Math.round(STEP * rate);
  const levels = Array.from({ length: Math.floor(samples.length / step) }, (_, i) => {
    let sum = 0;
    for (const x of samples.subarray(i * step, (i + 1) * step)) sum += x * x;
    return Math.sqrt(sum / step);
  });
  const loud = levels.toSorted((a, b) => b - a)[Math.floor(levels.length / 10)] ?? 0;
  const isSound = (level: number) => level > loud * SILENT;
  const first = Math.max(0, levels.findIndex(isSound));
  const last = levels.findLastIndex(isSound);
  const rests: Rest[] = [];
  let since = first;
  for (let i = first; i <= last; i++) {
    if (!isSound(levels[i] ?? 0)) continue;
    if ((i - since) * STEP >= SHORTEST) rests.push({ from: since * STEP, to: i * STEP });
    since = i + 1;
  }
  return { from: first * STEP, to: (last + 1) * STEP, rests };
}

/** After such a word the voice may rest, and after the second kind it does. */
const MAY_REST = /[,;:.!?…।॥—–)"”’]$/;
const RESTS = /[.!?।॥…]["”’)]*$/;

/**
 * Counted in letters. The signs that Indian vowels are written with belong to the letter before them. A voice slows down
 * before it rests.
 */
function lengthOf(word: string): number {
  const letters = word.match(/\p{L}/gu)?.length ?? 0;
  const digits = word.match(/\p{N}/gu)?.length ?? 0;
  return 1 + letters + 4 * digits + (MAY_REST.test(word) ? 2 : 0);
}

/** What it costs, in seconds of being wrong, to rest inside a phrase, to rest nowhere, and to go on over a full stop. */
const [ODD, NOWHERE, MISSED] = [0.5, 0.45, 0.8];

/** The place of a rest: before the word with this number. */
type Match = { word: number; rest: number; cost: number; before?: Match };

/** The second at which each word starts. */
export function timesOf(words: string[], { from, to, rests }: Heard): number[] {
  const quiet = rests.reduce((sum, rest) => sum + rest.to - rest.from, 0);
  const lengths = words.map(lengthOf);
  const pace = (to - from - quiet) / lengths.reduce((sum, length) => sum + length, 0);
  /** Seconds of talking before each word, if every letter took the same time. */
  const expected: number[] = [];
  /** Sentences that end before each word. */
  const ends: number[] = [];
  let [talked, ended] = [0, 0];
  for (const [i, word] of words.entries()) {
    expected.push(talked);
    ends.push(ended);
    talked += (lengths[i] ?? 0) * pace;
    if (RESTS.test(word)) ended++;
  }
  /** Seconds of talking before each rest. */
  let silence = 0;
  const spoken = rests.map((rest) => {
    const talk = rest.from - from - silence;
    silence += rest.to - rest.from;
    return talk;
  });

  /** How far off the words between two rests would be. */
  const between = (a: Match, word: number, talk: number) => {
    const missed = Math.max(0, (ends[word - 1] ?? 0) - (ends[a.word] ?? 0));
    const said = (expected[word] ?? talked) - (expected[a.word] ?? 0);
    return Math.abs(said - (talk - (spoken[a.rest] ?? 0))) + missed * MISSED;
  };
  const matches: Match[] = [{ word: 0, rest: -1, cost: 0 }];
  for (const [rest, talk] of spoken.entries()) {
    const found: Match[] = [];
    for (let word = 1; word < words.length; word++) {
      const odd = MAY_REST.test(words[word - 1] ?? '') ? 0 : ODD;
      let best: Match | undefined;
      for (const before of matches) {
        if (before.word >= word) continue;
        const cost = before.cost + between(before, word, talk) + (rest - before.rest - 1) * NOWHERE + odd;
        if (!best || cost < best.cost) best = { word, rest, cost, before };
      }
      if (best) found.push(best);
    }
    matches.push(...found);
  }
  const whole = (match: Match) =>
    match.cost + between(match, words.length, to - from - quiet) + (rests.length - match.rest - 1) * NOWHERE;
  const last = matches.reduce((best, match) => (whole(match) < whole(best) ? match : best));

  /** Between two rests, by their letters. */
  const times: number[] = [];
  const stops: { word: number; from: number; to: number }[] = [];
  for (let match: Match | undefined = last; match; match = match.before) {
    const rest = rests[match.rest] ?? { from, to: from };
    stops.unshift({ word: match.word, ...rest });
  }
  for (const [i, stop] of stops.entries()) {
    const next = stops[i + 1] ?? { word: words.length, from: to };
    const letters = lengths.slice(stop.word, next.word).reduce((sum, length) => sum + length, 0);
    let time = stop.to;
    for (let word = stop.word; word < next.word; word++) {
      times.push(time);
      time += ((lengths[word] ?? 0) / letters) * (next.from - stop.to);
    }
  }
  return times;
}
