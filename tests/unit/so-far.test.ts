import { expect, it } from 'vitest';
import { type Book, storyUntil } from '../../shared/book.ts';
import { LANGUAGES } from '../../shared/languages.ts';
import { hasStoryBefore } from '../../web/book/so-far.ts';
import { inOneText, isToldByI, whatHappened } from '../../worker/prompts/so-far.ts';

it('asks in the language of the page, and only about what was read', () => {
  const { system, said, answer } = whatHappened('Alice', { read: 'I fell.', last: 'I fell.' }, 'hi');
  expect(system).toContain(LANGUAGES.hi.name);
  expect(said).toEqual({ 'what they read': 'I fell.', 'the last lines': 'I fell.' });
  const hindi = {
    line_1: 'मैं और भाई साहब साथ रहते थे।',
    line_2: 'भाई साहब फ़ेल हुए और मैं पास हो गया।',
    line_3: 'मैं एक पतंग के पीछे भागा।',
    line_4: 'अब अब भाई साहब ने मेरा हाथ पकड़ लिया है।',
  };
  expect(answer.safeParse(hindi).success).toBe(true);
  expect(inOneText(hindi)).toMatch(/भागा। अब भाई साहब ने मेरा हाथ पकड़ लिया है।$/);
  const isRefused = (line_3: string) => !answer.safeParse({ ...hindi, line_3 }).success;
  expect(isRefused('I ran after a kite with the other boys.')).toBe(true);
  expect(isRefused('भाई साहब फ़ेल हुए और narrator पास हो गया।')).toBe(true);
  expect(answer.safeParse({ ...hindi, line_1: 'वे हरदम पढ़ते थे और मैं खेलता था।' }).success).toBe(false);
  expect(isRefused('फिर एक कबूतर ने उसे')).toBe(true);
});

it('calls whoever tells the book by name, if we know them', () => {
  const read = 'I had called upon my friend. “I live with my stepfather,” said Miss Stoner.';
  const { system, answer } = whatHappened(
    'Sherlock Holmes',
    { read, last: read, teller: 'Dr. Watson' },
    'en',
  );
  expect(system).toContain('The “I” of the book is Dr. Watson.');
  const told = {
    line_1: 'Dr. Watson visited Sherlock Holmes one morning.',
    line_2: 'Miss Stoner asked Holmes for help.',
    line_3: 'She has heard a whistle at night.',
    line_4: 'Now Holmes looks at the room.',
  };
  expect(answer.safeParse(told).success).toBe(true);
  expect(answer.safeParse({ ...told, line_3: 'Then I heard a whistle at night.' }).success).toBe(false);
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
});
