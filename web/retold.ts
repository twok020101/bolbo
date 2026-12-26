import type { Block, Chapter } from '../shared/book.ts';
import { sentenceStarts } from '../shared/sentences.ts';
import type { Lang, Part, Stage } from '../shared/story.ts';

/** A section that we retold, in the form every book has. */
export const chapterOfPart = ({ text, last }: Part, art: Stage['art'], lang: Lang): Chapter => ({
  blocks: [
    ...text[lang].map((paragraph, i) => ({ ...blockOf(paragraph, lang), art: art[i] })),
    { k: 'last', t: last[lang] },
  ],
});

/** Takes the `{word|meaning}` marks out of a paragraph, and keeps where they were. */
export function blockOf(paragraph: string, lang: Lang): Block {
  const words: NonNullable<Block['words']> = [];
  let t = '';
  for (const bit of paragraph.split(/(\{[^{}|]+\|[^{}|]+\})/)) {
    const [, word, meaning] = bit.match(/^\{(.+)\|(.+)\}$/) ?? [];
    if (word && meaning) words.push([t.length, t.length + word.length, meaning]);
    t += word ?? bit;
  }
  return { k: 'p', t, s: sentenceStarts(t, lang), ...(words.length && { words }) };
}
