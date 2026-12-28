import { expect, it } from 'vitest';
import { nextSection } from '../../shared/book.ts';
import { meet, meetBook } from '../../web/book/met.ts';
import { loadStage } from '../../web/stage/files.ts';
import { bookOf, isTellable, titleOf } from '../../web/stories.ts';

/** Books that others brought. Only what came with a video is known. */

const id = (n: number) => `u_${String(n).padStart(32, '0')}`;

it('has a name for every part that was seen, and nothing that can be opened', () => {
  expect(titleOf(id(1), 302, 'en')).toBe('');
  meetBook(id(1), 302, { title: 'A Road' });
  meetBook(id(1), 401, { title: 'A Road' });
  expect([302, 401].map((n) => titleOf(id(1), n, 'en'))).toEqual([
    'A Road, Chapter 3, Part 2',
    'A Road, Chapter 4',
  ]);
  expect(titleOf(id(1), 302, 'hi')).toBe('A Road, अध्याय 3, भाग 2');
  // The server alone knows whether 402 is there.
  expect(titleOf(id(1), 402, 'en')).toBe('');

  const book = bookOf(id(1));
  expect(book?.closed).toBe(true);
  expect(book && nextSection(book, 301)).toBeUndefined();
  expect(isTellable(book, 302)).toBe(false);
});

it('says “Part 1” when only the first chapter was seen', () => {
  meetBook(id(2), 101, { title: 'A River' });
  expect(titleOf(id(2), 101, 'en')).toBe('A River, Part 1');
});

it('plays a video with the stage that came with it', async () => {
  const question = { hi: 'क्या?', en: 'What?' };
  const lamp = { id: 'lamp', picture: 'thing-old-lamp', x: 50, h: 40 };
  const stage = { scenes: { scene_1: [lamp] }, answer: [], hint: '', art: {} };
  meet({ story: id(3), part: 101 }, { title: 'A House', author: '', question, stage });
  expect((await loadStage(id(3), 101)).scenes.scene_1).toHaveLength(1);
  expect((await loadStage(id(3), 102)).scenes).toEqual({});
});
