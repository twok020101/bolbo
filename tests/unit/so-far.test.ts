import { expect, it } from 'vitest';
import { type Book, storyUntil } from '../../shared/book.ts';
import type { Language } from '../../shared/languages.ts';
import { hasStoryBefore } from '../../web/book/so-far.ts';
import {
  inOneText,
  isToldByI,
  isWorthHearing,
  lastFew,
  pagesOf,
  whatMattered,
} from '../../worker/prompts/so-far.ts';

const answers = (lang: Language, read: string, answer: object) =>
  whatMattered('A book', { lines: [read], before: [] }, lang, isToldByI(read)).answer.safeParse({
    line: 1,
    ...answer,
  }).success;

it('takes one sentence, in the language of the page, that begins with who does it', () => {
  const read = 'भाई साहब फ़ेल हुए और छोटा भाई पास हो गया।';
  const isGood = (says: string, lang: Language = 'hi') => answers(lang, read, { says });
  expect(isGood('भाई साहब फ़ेल हुए और छोटा भाई पास हो गया।')).toBe(true);
  expect(isGood('भाई साहब फ़ेल हुए और छोटा भाई')).toBe(false);
  expect(isGood('The big brother failed again.')).toBe(false);
  expect(isGood('Big Brother ने कहा कि छोटा भाई पास हो गया।')).toBe(false);
  expect(isGood('भाई साहब फ़ेल हुए और narrator पास हो गया।')).toBe(false);
  expect(isGood('वे हरदम पढ़ते थे और छोटा भाई खेलता था।')).toBe(false);
  expect(isGood('The big brother failed again.', 'en')).toBe(true);
  expect(isGood('He failed again, and his brother passed.', 'en')).toBe(false);
  expect(answers('en', read, { line: 2, says: 'The big brother failed again.' })).toBe(false);
});

it('says “I” only in a book where someone says it', () => {
  const says = 'I ran after a kite with the other boys.';
  expect(answers('en', 'I saw a kite, and I ran after it.', { says })).toBe(true);
  expect(answers('en', '“I saw a kite,” said the boy, and he ran after it.', { says })).toBe(false);
});

it('asks about each section by itself, with the lines before it', () => {
  const long = (word: string) => Array.from({ length: 30 }, (_, i) => `${word} ${i} ${'x'.repeat(500)}`);
  const [first, second, ...more] = pagesOf([long('a'), long('b'), ['Too short.']]);
  expect(more).toEqual([]);
  expect(first?.before).toEqual([]);
  expect(first?.lines.at(-1)).toMatch(/^a 29 /);
  expect(first?.lines.join('').length).toBeLessThanOrEqual(12_000);
  expect(second?.before.map((line) => line.slice(0, 4))).toEqual(['a 27', 'a 28', 'a 29']);
});

it('is only heard when Prism has no doubt', () => {
  expect(isWorthHearing([0.03, 0.05, 0.97, 0.2])).toBe(true);
  expect(isWorthHearing([0.03, 0.05, 0.97, 0.6])).toBe(false);
  expect(isWorthHearing([0.7, 0.18, 0.63, 0.1])).toBe(false);
  expect(isWorthHearing([])).toBe(false);
});

it('says nothing twice', () => {
  const [passes, again, grabs] = [
    'The little brother passes the annual exam and comes first in the class while the older brother fails.',
    'The little brother passes the annual exam and comes first in the class while the elder brother fails.',
    'भाई साहब ने छोटे भाई का हाथ पकड़ लिया।।',
  ];
  expect(inOneText([passes, again, grabs])).toBe(`${passes} भाई साहब ने छोटे भाई का हाथ पकड़ लिया।`);
  expect(inOneText([])).toBe('');
});

it('never begins in our own words with someone who has no name', () => {
  const told = (...lines: string[]) => lines.map((en) => ({ en, hi: '' }));
  const five = told(
    'Two bulls live with Jhuri.',
    'They ran home once.',
    'A girl set them free.',
    'They broke a wall.',
    'Now they are to be sold.',
  );
  expect(lastFew(five).map(({ en }) => en)[0]).toBe('A girl set them free.');
  expect(lastFew(five.slice(0, 4)).map(({ en }) => en)[0]).toBe('Two bulls live with Jhuri.');
  expect(lastFew([])).toEqual([]);
});

it('knows whether someone in the book tells the story', () => {
  expect(isToldByI('I had called upon my friend. “You are late,” he said.')).toBe(true);
  expect(isToldByI('“I am late,” said the Rabbit. “I shall be late,” and it ran on along the river.')).toBe(
    false,
  );
  expect(isToldByI('भाई साहब पढ़ते थे और मैं खेलता था।')).toBe(true);
  expect(isToldByI('मीर—अब मैं क्या करूँ, मेरी तो जान गई।\nवे दोनों नदी के पार चले गए।')).toBe(false);
});

it('begins with the story they are in, where a book has many', () => {
  const book: Book = {
    id: 'tales',
    title: { hi: '', en: '' },
    author: { hi: '', en: '' },
    chapters: [],
    sections: [101, 102, 201, 202].map((n) => ({ n, from: [0, 0], words: 900, tellable: true })),
  };
  const numbers = (of: Book, n: number) => storyUntil(of, n).map((section) => section.n);
  expect(numbers(book, 201)).toEqual([101, 102, 201]);
  expect(numbers({ ...book, tales: true }, 202)).toEqual([201, 202]);
  expect(hasStoryBefore(book, 201, [0, 0])).toBe(true);
  expect(hasStoryBefore({ ...book, tales: true }, 201, [0, 0])).toBe(false);
  // The page after their first section.
  expect(hasStoryBefore({ ...book, tales: true }, 201, [40, 0.5])).toBe(true);
});
