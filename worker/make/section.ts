import { type Book, chapterOf, type Spot, sectionOf, sectionsIn, sentencesOf } from '../../shared/book.ts';
import { chapterOfPart } from '../../shared/retold.ts';
import type { Lang } from '../../shared/story.ts';
import type { Bindings } from '../env.ts';
import { bookFor, loadChapter, retoldOf } from '../stories.ts';

/** A section with its text: the sentences of each block, the first of which is at `from` in its chapter. */
export type SectionText = { book: Book; n: number; from: Spot; blocks: string[][] };

/**
 * Undefined when `me` may not open that book, when it has no such section, or no text in one language that the others
 * could be made from.
 */
export async function sectionText(
  env: Bindings,
  me: string,
  id: string,
  n: number,
): Promise<SectionText | undefined> {
  const book = await bookFor(env, me, id);
  const section = book && sectionOf(book, n);
  if (!section) return;
  const chapter = await loadChapter(env, id, chapterOf(n));
  if (!chapter) return;

  const inChapter = sectionsIn(book, chapterOf(n));
  const { from } = section;
  const [toBlock, toSentence] = inChapter[inChapter.indexOf(section) + 1]?.from ?? [chapter.blocks.length, 0];
  const blocks = chapter.blocks.slice(from[0], toSentence ? toBlock + 1 : toBlock).map((block, i) => {
    const at = from[0] + i;
    return sentencesOf(block).slice(i ? 0 : from[1], at === toBlock ? toSentence : undefined);
  });
  return { book, n, from, blocks };
}

/** The same for a page of what we retold, as it stands there in `lang`. */
export async function retoldText(
  env: Bindings,
  me: string,
  id: string,
  n: number,
  lang: Lang,
): Promise<SectionText | undefined> {
  const book = await bookFor(env, me, id);
  const part = book && sectionOf(book, n) && retoldOf(id, n);
  if (!part) return;
  return { book, n, from: [0, 0], blocks: chapterOfPart(part, {}, lang).blocks.map(sentencesOf) };
}

/** Undefined when that sentence isn't in this section. */
export const sentenceAt = ({ from, blocks }: SectionText, [block, sentence]: Spot): string | undefined =>
  blocks[block - from[0]]?.[block === from[0] ? sentence - from[1] : sentence];
