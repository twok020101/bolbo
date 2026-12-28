import { describe, expect, it } from 'vitest';
import {
  type Book,
  type Chapter,
  chapterOf,
  compareSpots,
  nextSection,
  sectionsIn,
  sentencesOf,
} from '../../shared/book.ts';
import { sentencesBetween } from '../../shared/sections.ts';
import { countWords } from '../../shared/sentences.ts';
import type { Cue, Lang, Person, Stage } from '../../shared/story.ts';
import { ANSWER, TELLER } from '../../shared/telling.ts';
import { isDrawable, isThing } from '../../worker/make/allowed.ts';
import { bare } from '../../worker/make/keywords.ts';
import { lastOf } from '../../worker/make/prepare.ts';

/** The whole books on the shelf, which scripts/add-book.ts wrote. What we retold is checked in stories.test.ts. */
const all = import.meta.glob<Book>('../../stories/*/book.json', { eager: true, import: 'default' });
const chapters = import.meta.glob<Chapter>('../../stories/*/chapter-*.json', {
  eager: true,
  import: 'default',
});
const books = Object.values(all).filter(({ lang }) => lang);
const cues = import.meta.glob<Cue>('../../stories/*/cue-*.json', { eager: true, import: 'default' });
const stages = import.meta.glob<Stage>('../../stories/*/stage-*.json', { eager: true, import: 'default' });
const casts = import.meta.glob<Person[]>('../../stories/*/people.json', { eager: true, import: 'default' });

const textOf = ({ id }: Book, n: number) => chapters[`../../stories/${id}/chapter-${n}.json`];

it('finds the books', () => expect(books.length).toBeGreaterThan(0));

describe.each(books)('$id', (book) => {
  const texts = book.chapters.map((_, i) => textOf(book, i + 1));

  it('has a text for every chapter, and no more', () => {
    expect(texts.every((text) => text && text.blocks.length > 0)).toBe(true);
    expect(textOf(book, texts.length + 1)).toBeUndefined();
  });

  it('names its chapters in Hindi too', () => {
    if (book.lang === 'hi') return;
    for (const { title, hi } of book.chapters) expect(hi, title).toMatch(/\p{Script=Devanagari}/u);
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
      ...Object.values(book.original?.label ?? {}),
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

const langs: Lang[] = ['hi', 'en'];
const tellable = books.flatMap((book) =>
  book.sections.filter((section) => section.tellable).map(({ n, from }) => ({ id: book.id, book, n, from })),
);

it('has cues only for sections that can be told', () => {
  const paths = tellable.map(({ id, n }) => `../../stories/${id}/cue-${n}.json`);
  expect(Object.keys(cues).sort()).toEqual(paths.sort());
});

describe.each(tellable)('$id $n can be told, so it', ({ id, book, n, from }) => {
  const cue = cues[`../../stories/${id}/cue-${n}.json`];
  const stage = stages[`../../stories/${id}/stage-${n}.json`];
  if (!cue || !stage) throw new Error(`${id} ${n} has no cue or no stage`);

  it('has its lines in both languages', () => {
    for (const { hi, en } of [cue.start, cue.question]) {
      expect(hi).toMatch(/\p{Script=Devanagari}/u);
      expect(en).toMatch(/^[^\p{Script=Devanagari}]+$/u);
    }
    for (const line of [cue.last, cue.start, cue.question].flatMap(Object.values)) {
      expect(line.trim()).not.toBe('');
      expect(line).toBe(line.normalize('NFC'));
    }
    for (const line of [cue.start, cue.question].flatMap(Object.values)) expect(line).not.toMatch(/["'–—]/);
    for (const lang of langs) expect(cue.start[lang]).toMatch(/…$/);
  });

  it('says what happened so far, for whoever reads on from here', () => {
    expect(cue.soFar !== undefined).toBe(nextSection(book, n) !== undefined);
    if (!cue.soFar) return;
    expect(cue.soFar.hi).toMatch(/^[^A-Za-z]+[।?]$/);
    expect(cue.soFar.en).toMatch(/^[^\p{Script=Devanagari}"'–—]+[.?]$/u);
    for (const line of Object.values(cue.soFar)) {
      expect(line).toBe(line.normalize('NFC'));
      // It lies over the page it is about.
      expect(line.length).toBeLessThan(180);
    }
  });

  it('asks for a thing', () => {
    expect(cue.question.hi).toMatch(/(^|\s)आप.*\?$/);
    expect(cue.question.hi).not.toMatch(/किसने|किसको|कौन(?!-)/);
    expect(cue.question.en).toMatch(/\?$/);
    expect(cue.question.en).not.toMatch(/^whom?\b/i);
  });

  it('stops on the last sentence of the book', () => {
    const blocks = textOf(book, chapterOf(n))?.blocks ?? [];
    const next = sectionsIn(book, chapterOf(n)).find((section) => section.n > n);
    const text = sentencesBetween(blocks, from, next?.from ?? [blocks.length, 0]);
    const real = lastOf(text.filter((sentences) => sentences.join('').trim() !== ''));
    expect(cue.last[book.lang === 'hi' ? 'hi' : 'en']).toBe(real.en);
  });

  it('has names, and scenes that can be told apart', () => {
    expect(cue.names.length).toBeGreaterThan(0);
    expect(cue.names.length).toBeLessThanOrEqual(10);
    const names = cue.scenes.map((scene) => scene.id);
    expect(names.length).toBeGreaterThanOrEqual(3);
    expect(new Set([...names, TELLER, ANSWER]).size).toBe(names.length + 2);
    for (const { when, keywords } of cue.scenes) {
      expect(when).not.toBe('');
      expect(keywords.some((word) => /\p{Script=Devanagari}/u.test(word))).toBe(true);
      expect(keywords.some((word) => /[a-z]/i.test(word))).toBe(true);
      const all = keywords.map(bare);
      const repeats = all.filter((word, i) => all.some((other, j) => i !== j && word.startsWith(other)));
      expect(repeats).toEqual([]);
    }
  });

  it('has a stage for just these scenes, and only people from the book', () => {
    expect(Object.keys(stage.scenes)).toEqual(cue.scenes.map((scene) => scene.id));
    const people = casts[`../../stories/${id}/people.json`] ?? [];
    const { scenes, cast = [], answer } = stage;
    for (const { id: who, picture } of [...Object.values(scenes).flat(), ...cast, ...answer]) {
      // Someone from another story.
      if (picture.includes('/')) continue;
      if (who === 'thing') expect(isThing(picture.replace('thing-', '').replaceAll('-', ' '))).toBe(true);
      // The second man of a book wears other clothes, as in man_b-stand.
      else
        expect(picture.replace(/(_[bc])?-(stand|act|low)$/, '')).toBe(
          people.find((person) => person.id === who)?.shape,
        );
    }
  });
});

describe.each(Object.entries(casts))('%s', (_, people) => {
  it('is a list of people that can be drawn', () => {
    expect(people.map(({ id }) => id)).toEqual(people.map((_, i) => `p${i + 1}`));
    for (const { latin, hindi, looks } of people) {
      expect([latin, hindi].map((name) => name.trim())).not.toContain('');
      expect(isDrawable(looks)).toBe(true);
    }
  });
});
