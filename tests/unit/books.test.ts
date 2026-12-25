import { describe, expect, it } from 'vitest';
import {
  type Book,
  type Chapter,
  chapterOf,
  compareSpots,
  sectionsIn,
  sentencesOf,
} from '../../shared/book.ts';
import { countWords } from '../../shared/sentences.ts';

/** The whole books on the shelf, which scripts/add-book.ts wrote. What we retold is checked in stories.test.ts. */
const all = import.meta.glob<Book>('../../stories/*/book.json', { eager: true, import: 'default' });
const chapters = import.meta.glob<Chapter>('../../stories/*/chapter-*.json', {
  eager: true,
  import: 'default',
});
const books = Object.values(all).filter(({ lang }) => lang);

const textOf = ({ id }: Book, n: number) => chapters[`../../stories/${id}/chapter-${n}.json`];

it('finds the books', () => expect(books.length).toBeGreaterThan(0));

describe.each(books)('$id', (book) => {
  const texts = book.chapters.map((_, i) => textOf(book, i + 1));

  it('has a text for every chapter, and no more', () => {
    expect(texts.every((text) => text && text.blocks.length > 0)).toBe(true);
    expect(textOf(book, texts.length + 1)).toBeUndefined();
  });

  it('starts every section at a real sentence, in the order they are read', () => {
    for (const [i, text] of texts.entries()) {
      const sections = sectionsIn(book, i + 1);
      expect(sections.map(({ n }) => n)).toEqual(sections.map((_, k) => (i + 1) * 100 + k + 1));
      expect(sections[0]?.from).toEqual([0, 0]);
      for (const [k, { from }] of sections.entries()) {
        const block = text?.blocks[from[0]];
        expect(block && sentencesOf(block)[from[1]]?.trim(), `${i + 1}, ${from}`).toBeTruthy();
        if (k > 0) expect(compareSpots(sections[k - 1]?.from ?? [0, 0], from)).toBeLessThan(0);
      }
    }
    expect(book.sections.map(({ n }) => n)).toEqual(
      book.sections.map(({ n }) => n).toSorted((a, b) => a - b),
    );
    expect(book.sections.every(({ n }) => texts[chapterOf(n) - 1])).toBe(true);
  });

  it('counts its words right', () => {
    for (const [i, text] of texts.entries()) {
      const real = text?.blocks.reduce((sum, { t }) => sum + countWords(t), 0) ?? 0;
      const inSections = sectionsIn(book, i + 1).reduce((sum, { words }) => sum + words, 0);
      for (const words of [book.chapters[i]?.words ?? 0, inSections]) {
        expect(Math.abs(words - real) / real, `chapter ${i + 1}`).toBeLessThan(0.01);
      }
    }
  });

  it('points only at letters that are there', () => {
    for (const { t, s = [0], em = [] } of texts.flatMap((text) => text?.blocks ?? [])) {
      expect(s[0]).toBe(0);
      expect(s.every((at, i) => i === 0 || (at > (s[i - 1] ?? 0) && at < t.length))).toBe(true);
      expect(em.every(([from, to]) => from >= 0 && from < to && to <= t.length)).toBe(true);
    }
  });

  it('is clean', () => {
    const names = [
      ...Object.values(book.title),
      ...Object.values(book.author),
      ...Object.values(book.original.label),
    ];
    const lines = [...names, ...book.chapters.map(({ title }) => title)];
    for (const { k, t, notes = [] } of texts.flatMap((text) => text?.blocks ?? [])) {
      lines.push(t, ...notes.flat());
      expect(t === '', t).toBe(k === 'gap' || k === 'pic');
    }
    for (const line of lines) {
      expect(line).toBe(line.normalize('NFC'));
      expect(line).toBe(line.trim());
      expect(line).not.toMatch(/gutenberg|https?:| {2}|[\u00ad\u200b\ufeff\ufffd]/i);
      // Only a verse has more than one line.
      expect(line.replaceAll('\n', '')).not.toMatch(/\p{Cc}/u);
    }
    for (const { title } of book.chapters) expect(title).not.toMatch(/^(chapter|[ivxlc\d]+[.:])/i);
  });
});
