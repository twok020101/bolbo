import { expect, it } from 'vitest';
import type { Block } from '../../shared/book.ts';
import { sentencesOf } from '../../shared/book.ts';
import { otherThan, translatedBlocks } from '../../web/book/translated.ts';

const blocks: Block[] = [
  { k: 'h2', t: 'The Pool' },
  { k: 'p', t: 'One. Two. ', s: [0, 5], em: [[0, 3]] },
  { k: 'p', t: 'Three. Four.', s: [0, 7] },
];

it('puts every sentence in the place of its original', () => {
  const [head, first, second] = translatedBlocks(blocks, [
    {
      from: [1, 0],
      blocks: [
        ['एक। ', 'दो। '],
        ['तीन। ', 'चार।'],
      ],
      left: [],
    },
  ]);
  expect(head).toBe(blocks[0]);
  // What was in italics is somewhere else in another language.
  expect(first).toEqual({ k: 'p', t: 'एक। दो। ', s: [0, 4] });
  expect(second && sentencesOf(second)).toEqual(['तीन। ', 'चार।']);
});

it('starts in the middle of a block when its section does', () => {
  const [, , second] = translatedBlocks(blocks, [{ from: [2, 1], blocks: [['चार।']], left: [] }]);
  expect(second && sentencesOf(second)).toEqual(['Three. ', 'चार।']);
});

it('leaves a block as the writer wrote it when it could not be translated', () => {
  const sections = [
    {
      from: [1, 0] as [number, number],
      blocks: [
        ['One. ', 'Two. '],
        ['तीन। ', 'चार।'],
      ],
      left: [1],
    },
  ];
  expect(translatedBlocks(blocks, sections)[1]).toBe(blocks[1]);
});

it('translates into the reader’s own language, or the other one when the book is in that', () => {
  expect([
    otherThan('en', 'hi'),
    otherThan('hi', 'hi'),
    otherThan('hi', 'en'),
    otherThan('fr', 'en'),
  ]).toEqual(['hi', 'en', 'en', 'en']);
});
