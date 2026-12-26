import { z } from 'zod';
import type { NewBook, SentBook } from '../shared/api.ts';
import {
  type Block,
  type Book,
  type Chapter,
  compareSpots,
  nextSection,
  sectionsIn,
  sentencesOf,
} from '../shared/book.ts';
import { countWords } from '../shared/sentences.ts';
import type { Cue } from '../shared/story.ts';
import {
  BLOCK_LETTERS,
  BLOCKS,
  BOOK_BYTES,
  BOOK_WORDS,
  CHAPTERS,
  isUpload,
  SECTIONS_IN_CHAPTER,
  TITLE_LETTERS,
} from '../shared/upload.ts';
import { addBook, finishBook, ownsBook } from './db/books.ts';
import type { TellingRow } from './db/common.ts';
import { removeBooks } from './delete.ts';
import type { Bindings } from './env.ts';
import { numbered, readBookFile, removeBookFiles, saveBookFile, writeJson } from './files.ts';
import { oneLine } from './guard.ts';
import { Refused } from './refused.ts';

/**
 * A book on its way in. A phone made it from an EPUB, and anyone can send anything, so all of it is checked here: what
 * doesn't fit is refused, never repaired, because every place in a book is a number.
 */

/* The list of chapters and sections */

const Count = z.int().min(0);
const Name = oneLine(TITLE_LETTERS);

/** Every chapter starts with a section, and its sections are numbered 1, 2, 3 in the order they are read. */
function isInOrder({ chapters, sections }: Pick<NewBook, 'chapters' | 'sections'>): boolean {
  let next = 0;
  for (const i of chapters.keys()) {
    const start = next;
    while (sections[next]?.n === (i + 1) * 100 + next - start + 1) next++;
    const own = sections.slice(start, next);
    const areRising = own.every(({ from }, k) => {
      const before = own[k - 1]?.from;
      return before ? compareSpots(before, from) < 0 : compareSpots(from, [0, 0]) === 0;
    });
    if (own.length < 1 || own.length > SECTIONS_IN_CHAPTER || !areRising) return false;
  }
  return next === sections.length;
}

export const NewBookShape = z
  .object({
    id: z.string().refine(isUpload),
    title: Name.min(1),
    author: Name,
    lang: z.string().regex(/^[a-z]{2,3}$/),
    chapters: z
      .array(z.object({ title: Name, words: Count.min(1) }))
      .min(1)
      .max(CHAPTERS),
    sections: z.array(z.object({ n: Count, from: z.tuple([Count, Count]), words: Count })),
  })
  .refine(isInOrder)
  .refine((book) => wordsIn(book) <= BOOK_WORDS) satisfies z.ZodType<NewBook>;

const wordsIn = ({ chapters }: Pick<NewBook, 'chapters'>) =>
  chapters.reduce((sum, { words }) => sum + words, 0);

/* One chapter */

const isPlain = (text: string) =>
  !/\p{Cc}/u.test(text) && text.isWellFormed() && text === text.normalize('NFC');

function isSound(block: Block): boolean {
  const { k, t, s = [0], em = [], notes = [] } = block;
  // Only a verse has lines.
  return (
    isPlain(k === 'verse' ? t.replaceAll('\n', '') : t) &&
    (t === '') === (k === 'gap' || k === 'pic') &&
    s[0] === 0 &&
    s.every((at, i) => i === 0 || (at > (s[i - 1] ?? 0) && at < t.length)) &&
    sentencesOf(block).every((sentence) => sentence.isWellFormed()) &&
    em.every(([from, to]) => from < to && to <= t.length) &&
    notes.flat().every(isPlain)
  );
}

/** Not the kinds of block, pictures and easier words that only our own retellings have. */
export const ChapterShape = z.object({
  blocks: z
    .array(
      z
        .strictObject({
          k: z.enum(['p', 'h2', 'h3', 'quote', 'verse', 'gap', 'pic']),
          t: z.string().max(BLOCK_LETTERS),
          s: z.array(Count).min(1).optional(),
          em: z.array(z.tuple([Count, Count])).optional(),
          notes: z.array(z.tuple([z.string().max(20), z.string().max(BLOCK_LETTERS)])).optional(),
        })
        .refine(isSound),
    )
    .min(1)
    .max(BLOCKS),
}) satisfies z.ZodType<Chapter>;

/** Whether this is the chapter that the list spoke of: about as long, and with a sentence where each section starts. */
export function fits(book: Book, n: number, { blocks }: Chapter): boolean {
  const words = blocks.reduce((sum, { t }) => sum + countWords(t), 0);
  const most = (book.chapters[n - 1]?.words ?? 0) * 1.1 + 50;
  const isThere = ([block, sentence]: [number, number]) => sentence < (blocks[block]?.s ?? [0]).length;
  return words <= most && sectionsIn(book, n).every(({ from }) => blocks[from[0]] && isThere(from));
}

/* Saving it */

/** The same book again changes nothing: a phone that lost its connection asks which chapters are still missing. */
export async function startBook({ DB, MEDIA }: Bindings, me: string, sent: NewBook): Promise<SentBook> {
  const { id, title, author, lang, chapters } = sent;
  const book = await addBook(DB, me, { id, title, author, lang, words: wordsIn(sent) });
  if (typeof book === 'string') throw new Refused(book, 'no room for another book');
  if (!(await readBookFile(MEDIA, id, 'book'))) {
    await saveBookFile(MEDIA, id, 'book', {
      id,
      title: { hi: title, en: title },
      author: { hi: author, en: author },
      lang,
      chapters,
      // Which of them can be told is seen from the cues that are there.
      sections: sent.sections.map((section) => ({ ...section, tellable: false })),
    });
  }
  const { numbers } = await numbered(MEDIA, id, 'chapter');
  return { ...book, has: [...numbers] };
}

/** Saves a chapter once. The same one again changes nothing: people may already have told a part of it. */
export async function addChapter(env: Bindings, me: string, id: string, n: number, sent: Chapter) {
  const { DB, MEDIA } = env;
  const book = (await ownsBook(DB, me, id)) ? await readBookFile(MEDIA, id, 'book') : null;
  if (!book?.chapters[n - 1]) throw new Refused('gone');
  const before = await numbered(MEDIA, id, 'chapter');
  if (before.numbers.has(n)) return;
  if (!fits(book, n, sent)) throw new Refused('bad');

  await saveBookFile(MEDIA, id, `chapter-${n}`, sent);
  // They may have deleted the book in the meantime.
  if (!(await ownsBook(DB, me, id))) return removeBookFiles(MEDIA, id);
  // Counted again, because chapters may arrive at the same time.
  const { numbers, bytes } = await numbered(MEDIA, id, 'chapter');
  if (bytes > BOOK_BYTES) {
    await removeBooks(env, [id]);
    throw new Refused('bad', 'more text than a book has');
  }
  if (numbers.size === book.chapters.length) await finishBook(DB, id);
}

/**
 * Puts what others may know of the book beside a telling of it, so that it outlives the book. Never the book's own
 * lines, which the cue has too.
 */
export async function copyBook(
  { MEDIA }: Bindings,
  { id, story, part }: TellingRow,
  { question, onlyFamily }: Cue,
): Promise<void> {
  const [book, stage, cast] = await Promise.all([
    readBookFile(MEDIA, story, 'book'),
    readBookFile(MEDIA, story, `stage-${part}`),
    readBookFile(MEDIA, story, 'cast'),
  ]);
  if (!book) throw new Refused('gone');
  await writeJson(MEDIA, id, 'book', {
    title: book.title.en,
    author: book.author.en,
    question,
    stage: stage ?? undefined,
    cast: cast ?? undefined,
    onlyFamily,
    next: nextSection(book, part)?.n,
  });
}
