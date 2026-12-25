import type { SceneWords } from '../../shared/story.ts';
import { type Line, TELLER, type Word } from '../../shared/telling.ts';
import { splitSentences } from './sentences.ts';

/** Letters and numbers only, so that two spellings of the same words can be compared. */
export const bare = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    // These two hide inside Hindi words. They are not spaces.
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

/** Without the punctuation around it. */
export const trimmed = (text: string) =>
  text.normalize('NFC').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');

/** The scene whose key words come up most. A sentence without any stays in the scene before it. */
export function linesByKeywords(words: Word[], scenes: SceneWords[]): Line[] {
  const sentences = splitSentences(words);
  const found = sentences.map(({ text }) => sceneByKeywords(text, scenes));
  let scene = found.find((id) => id !== null) ?? TELLER;
  return sentences.map(({ from, to }, i) => {
    scene = found[i] ?? scene;
    return { from, to, scene };
  });
}

/** Null when no key word comes up. A key word matches the start of a word. */
export function sceneByKeywords(sentence: string, scenes: SceneWords[]): string | null {
  const text = ` ${bare(sentence)}`;
  let best: string | null = null;
  let most = 0;
  for (const { id, keywords } of scenes) {
    const count = keywords.filter((keyword) => text.includes(` ${bare(keyword)}`)).length;
    if (count > most) [best, most] = [id, count];
  }
  return best;
}
