import type { Block, Book, Chapter } from '../../shared/book.ts';
import { sentenceStarts } from '../../shared/sentences.ts';
import type * as Stories from '../../worker/stories.ts';

/** A small whole book, because the real ones may change. `withMadeUpBook` puts it on the shelf beside them. */

const block = (k: Block['k'], t: string): Block => ({ k, t, s: sentenceStarts(t, 'en') });
const paragraph = (n: number) =>
  block(
    'p',
    `The fox came to house number ${n}. “Is the tailor in?” she asked. Nobody at number ${n} said a word.`,
  );

const FIRST: Chapter = {
  blocks: [
    block('h2', 'The Fox’s Coat'),
    block('p', 'A fox had a coat with a hole in it. She was cold! Then she set out.'),
    { k: 'pic', t: '' },
    block('verse', 'Needle and thread,\nneedle and thread,\nwho will sew for the fox?\n'),
    block('gap', '* * *'),
    // Long enough for three pieces. Section 102 starts in the middle of the second of these.
    ...Array.from({ length: 30 }, (_, i) => paragraph(i + 1)),
  ],
};
const SECOND: Chapter = { blocks: [block('p', 'The tailor was a hedgehog.')] };

export const BOOK: Book = {
  id: 'made-up-book',
  title: { hi: 'लोमड़ी का कोट', en: 'The Fox’s Coat' },
  author: { hi: 'कोई नहीं', en: 'Nobody' },
  lang: 'en',
  original: { url: 'https://example.org', label: { hi: 'कहीं नहीं', en: 'Nowhere' } },
  chapters: [
    { title: 'The Hole', words: 600 },
    { title: 'The Tailor', words: 5 },
  ],
  sections: [
    { n: 101, from: [0, 0], words: 60, tellable: false },
    { n: 102, from: [6, 1], words: 540, tellable: false },
    { n: 201, from: [0, 0], words: 5, tellable: false },
  ],
};
export const CHAPTERS = [FIRST, SECOND];

export const withMadeUpBook = (stories: typeof Stories): typeof Stories => ({
  ...stories,
  bookFor: async (env, me, id) => (id === BOOK.id ? BOOK : stories.bookFor(env, me, id)),
  loadChapter: async (env, id, chapter) =>
    id === BOOK.id ? CHAPTERS[chapter - 1] : stories.loadChapter(env, id, chapter),
});
