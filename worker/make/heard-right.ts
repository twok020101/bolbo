/** A copied voice sometimes says its last words again, or makes some up. Saaras hears that, and this finds it. */

type Heard = { text: string; start: number | null; end: number | null };

/**
 * `off` is how many letters are wrong, missing or too many, for each letter of the text. `until` is when the last word
 * of the text is over, in seconds, if more words come after it.
 */
export type Match = { off: number; until?: number };

const lettersOf = (text: string): string[] => [
  ...text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, ''),
];

/** Compares the text with everything that was heard until each word, and finds where it fits best. */
export function heardRight(text: string, words: Heard[]): Match {
  const said = lettersOf(text);
  if (!said.length) return { off: 0 };
  /** How many letters to change until the first `i` letters of the text are what was heard so far. */
  let changes = Array.from({ length: said.length + 1 }, (_, i) => i);
  let best = { changes: said.length, words: 0 };
  for (const [n, word] of words.entries()) {
    for (const letter of lettersOf(word.text)) {
      const next = [(changes[0] ?? 0) + 1];
      for (const [i, wanted] of said.entries())
        next.push(
          Math.min(
            (changes[i] ?? 0) + (wanted === letter ? 0 : 1),
            (changes[i + 1] ?? 0) + 1,
            (next[i] ?? 0) + 1,
          ),
        );
      changes = next;
    }
    const now = changes[said.length] ?? 0;
    if (now < best.changes) best = { changes: now, words: n + 1 };
  }
  const off = best.changes / said.length;
  if (best.words === 0 || best.words === words.length) return { off };
  const until = words[best.words - 1]?.end ?? words[best.words]?.start;
  return { off, ...(until && { until }) };
}
