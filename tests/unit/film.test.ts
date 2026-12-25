import { expect, it } from 'vitest';
import type { Telling } from '../../shared/telling.ts';
import { newestAnswerAt, withYou } from '../../web/film.ts';

const telling = (id: string, by: string, secs: number): Telling => ({
  v: 1,
  id,
  story: 'bade-bhai-sahab',
  part: 1,
  lang: 'hi-IN',
  by,
  audio: { url: '', secs, voice: 'own' },
  words: [],
  lines: [],
});
const asha = telling('a', 'आशा', 42);
const papa = telling('p', 'पापा', 7.5);
const maa = telling('m', 'माँ', 9);

it('starts at the newest answer, which is the last one', () => {
  expect(newestAnswerAt([asha, papa, maa])).toBe(49.5);
  expect(newestAnswerAt([asha, papa])).toBe(42);
});

it('starts at the beginning while nobody has answered', () => {
  expect(newestAnswerAt([asha])).toBe(0);
});

it('says "You" only on their own card, and keeps the order', () => {
  expect(withYou([asha, papa, maa], 'p', 'आप').map(({ by }) => by)).toEqual(['आशा', 'आप', 'माँ']);
  expect(withYou([asha, papa], undefined, 'आप')).toEqual([asha, papa]);
});
