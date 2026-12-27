import { type Block, type Chapter, sentencesOf } from './book.ts';
import { sentenceStarts } from './sentences.ts';
import { speechIn } from './speech.ts';
import type { Lang, Part, Stage } from './story.ts';

/** A section that we retold, in the form every book has. */
export const chapterOfPart = ({ text, last, who }: Part, art: Stage['art'], lang: Lang): Chapter => ({
  blocks: [
    ...text[lang].map((paragraph, i) => ({ ...spoken(blockOf(paragraph, lang), who?.[i]), art: art[i] })),
    { k: 'last', t: last[lang] },
  ],
});

function spoken(block: Block, who?: string[]): Block {
  if (!who) return block;
  const [name = '', ...others] = who;
  return { ...block, who: others.length > 0 ? who : speechIn(sentencesOf(block)).map(() => name) };
}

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
