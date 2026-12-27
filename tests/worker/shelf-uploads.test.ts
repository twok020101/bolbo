import { describe, expect, it } from 'vitest';
import type { Book, Chapter } from '../../shared/book.ts';
import { CHAPTER_BYTES, isUpload, LIST_BYTES } from '../../shared/upload.ts';
import { ChapterShape, fits, NewBookShape } from '../../worker/uploads.ts';
import { newId } from './an-upload.ts';

/** The whole books on the shelf went through the same importer as an upload, so the server has to accept all of them. */
const all = import.meta.glob<Book>('../../stories/*/book.json', { eager: true, import: 'default' });
const chapters = import.meta.glob<Chapter>('../../stories/*/chapter-*.json', {
  eager: true,
  import: 'default',
});
const books = Object.values(all).filter(({ lang }) => lang);
const bytesOf = (value: object) => new TextEncoder().encode(JSON.stringify(value)).length;

it('finds the books', () => expect(books.length).toBeGreaterThan(0));

describe.each(books)('$id', (book) => {
  it('could be uploaded', () => {
    const sent = { ...book, id: newId(), title: book.title.en, author: book.author.en };
    expect(NewBookShape.safeParse(sent).error).toBeUndefined();
    expect(bytesOf(sent)).toBeLessThan(LIST_BYTES / 10);
    for (const n of book.chapters.keys()) {
      const { blocks } = chapters[`../../stories/${book.id}/chapter-${n + 1}.json`] ?? { blocks: [] };
      // Who talks is found out later, and only for the shelf.
      const chapter = { blocks: blocks.map(({ who: _, ...block }) => block) };
      expect(ChapterShape.safeParse(chapter).error).toBeUndefined();
      expect(fits(book, n + 1, chapter), `chapter ${n + 1}`).toBe(true);
      expect(bytesOf(chapter)).toBeLessThan(CHAPTER_BYTES / 3);
    }
  });

  it('is not taken for an upload', () => expect(isUpload(book.id)).toBe(false));
});
