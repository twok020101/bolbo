import { type Block, type Book, type Spot, sectionAt, sectionsIn, sentencesOf } from '../../shared/book.ts';
import { endOf, slicesOf } from './slices.ts';
import type { Stretch } from './taken.ts';
import { wordsOf } from './timing.ts';

/** The words that someone reads aloud from a place on, in the order they stand. */

export type PageWord = Stretch & { text: string };

const isRead = ({ k }: Block) => k !== 'gap' && k !== 'pic';

/** Until it is their turn to tell, or until the chapter ends. */
export function wordsFrom(book: Book, chapter: number, blocks: Block[], from: Spot): PageWord[] {
  const sections = sectionsIn(book, chapter);
  const here = sectionAt(book, chapter, from);
  const last =
    sections.slice(here && sections.indexOf(here)).find(({ tellable }) => tellable) ?? sections.at(-1);
  if (!last) return [];
  return slicesOf(blocks, from, endOf(book, last, blocks)).flatMap(({ block, at, sentences }) =>
    isRead(block)
      ? sentences.flatMap((s) =>
          wordsOf(sentencesOf(block)[s] ?? '').map(
            ({ text, from }): PageWord => ({ text, from: [at, s, from], to: [at, s, from + text.length] }),
          ),
        )
      : [],
  );
}
