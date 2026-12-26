import type { Both } from '../../shared/story.ts';
import { bare } from './keywords.ts';

/** What a section gets where 105B has no good answer, so that it can always be told. */

export const START: Both = { en: 'So this is how it went…', hi: 'तो हुआ यूँ कि…' };

const QUESTIONS: Both[] = [
  { en: 'What would you have put in your bag for this?', hi: 'इसके लिए आप अपने झोले में क्या रखते?' },
  { en: 'What does this remind you of from home?', hi: 'इससे आपको घर की कौन-सी चीज़ याद आती है?' },
  { en: 'What would you eat after a day like this?', hi: 'ऐसे दिन के बाद आप क्या खाते?' },
];

/** Fits any section, and the next section gets another one. */
export const questionFor = (n: number): Both => {
  const [first, second, third] = QUESTIONS as [Both, Both, Both];
  return [first, second, third][n % 3] ?? first;
};

/** In letters. Only a sign for the model, so it doesn't have to end well. */
const LONGEST_WHEN = 160;

/** How a piece begins, instead of a sentence that says what happens in it. */
export const beginningOf = (piece: string): string =>
  piece.replace(/\s+/g, ' ').trim().slice(0, LONGEST_WHEN);

const MOST_KEYWORDS = 6;
/** Shorter words are hardly ever about one scene only. */
const SHORTEST_KEYWORD = 4;

/** The words of each piece that come up in it, and less in the others. Only in the language of the book. */
export function keywordsFrom(pieces: string[]): string[][] {
  const counts = pieces.map((piece) => {
    const count = new Map<string, number>();
    for (const word of bare(piece).split(' ')) count.set(word, (count.get(word) ?? 0) + 1);
    return count;
  });
  const elsewhere = (word: string, piece: number) =>
    counts.reduce((sum, count, i) => sum + (i === piece ? 0 : (count.get(word) ?? 0)), 0);
  return counts.map((count, i) =>
    [...count]
      .filter(([word]) => word.length >= SHORTEST_KEYWORD && /\p{L}/u.test(word))
      .map(([word, here]) => ({ word, score: here - 2 * elsewhere(word, i) }))
      .sort((a, b) => b.score - a.score || b.word.length - a.word.length)
      .slice(0, MOST_KEYWORDS)
      .map(({ word }) => word),
  );
}
