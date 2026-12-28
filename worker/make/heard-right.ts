/** A copied voice sometimes says words again, or makes some up. Saaras hears that, and this finds them. */

type Heard = { text: string; start: number | null; end: number | null };
/** In seconds. */
export type Span = { from: number; to: number };

/**
 * `off` is how many letters are wrong or missing, for each letter of the text. `extra` is when words were said that are
 * not in the text.
 */
export type Match = { off: number; extra: Span[] };

/** A word that is too much is left out as a whole, not a letter here and a letter there. So that is a little cheaper. */
const [LETTER, WHOLE] = [100, 99];
/** After a word and before the next one, in seconds. */
const FADES = 0.12;
const STARTS = 0.04;

const lettersOf = (text: string): string[] => [
  ...text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, ''),
];

/** A way to get from the words to the text: what it costs, which words it leaves out, and what those cost. */
type Way = { cost: number; out: number[]; saved: number };

/** Compares the letters of the text with those of the words that were heard. */
export function heardRight(text: string, words: Heard[]): Match {
  const said = lettersOf(text);
  if (!said.length) return { off: 0, extra: [] };
  let ways: Way[] = Array.from({ length: said.length + 1 }, (_, i) => ({
    cost: i * LETTER,
    out: [],
    saved: 0,
  }));
  for (const [n, word] of words.entries()) {
    const letters = lettersOf(word.text);
    const before = ways;
    for (const letter of letters) {
      const next = [more(ways[0], LETTER)];
      for (const [i, wanted] of said.entries())
        next.push(
          cheapest(
            more(ways[i], wanted === letter ? 0 : LETTER),
            more(ways[i + 1], LETTER),
            more(next[i], LETTER),
          ),
        );
      ways = next;
    }
    const whole = letters.length * WHOLE;
    ways = ways.map((way, i) => {
      const without = before[i];
      // Of words that were said twice, the later ones go.
      if (!without || !letters.length || without.cost + whole > way.cost) return way;
      return { cost: without.cost + whole, out: [...without.out, n], saved: without.saved + whole };
    });
    // The letters of the text that this word left out may stand in the next one.
    for (let i = 1; i < ways.length; i++) ways[i] = cheapest(ways[i], more(ways[i - 1], LETTER));
  }
  const best = ways[said.length] ?? { cost: said.length * LETTER, out: [], saved: 0 };
  return { off: (best.cost - best.saved) / said.length / LETTER, extra: spansOf(words, new Set(best.out)) };
}

const NEVER: Way = { cost: Number.POSITIVE_INFINITY, out: [], saved: 0 };
const more = (way: Way = NEVER, by: number): Way => (by ? { ...way, cost: way.cost + by } : way);
const cheapest = (first: Way = NEVER, ...others: Way[]): Way =>
  others.reduce((best, way) => (way.cost < best.cost ? way : best), first);

/** From the end of the word before until the start of the word after. One that Saaras gave no time stays. */
function spansOf(words: Heard[], out: Set<number>): Span[] {
  const spans: Span[] = [];
  for (let first = 0; first < words.length; first++) {
    if (!out.has(first)) continue;
    let last = first;
    while (out.has(last + 1)) last++;
    const [before, after] = [words[first - 1], words[last + 1]];
    const start = words[first]?.start ?? before?.end;
    const end = after ? (after.start ?? words[last]?.end) : Number.POSITIVE_INFINITY;
    if (start != null && end != null) {
      const ended = before?.end ?? start;
      const from = first ? Math.min(ended + FADES, Math.max(start, ended)) : 0;
      if (end - STARTS > from) spans.push({ from, to: end - STARTS });
    }
    first = last;
  }
  return spans;
}
