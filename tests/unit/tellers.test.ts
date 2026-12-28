import { expect, it } from 'vitest';
import type { Book } from '../../shared/book.ts';
import { tellerName } from '../../web/names.ts';

/** The scripts of our AI storytellers. What reads them, scripts/tellers.ts, needs files, which these tests don't have. */

type Script = { story: string; part: number; lines: string[]; answer: string[] };
type Teller = { name: string; voice: string; lang: string; tellings: Script[] };
const tellers = import.meta.glob<Teller>('../../scripts/tellers/*.json', { eager: true, import: 'default' });
const books = import.meta.glob<Book>('../../stories/*/book.json', { eager: true, import: 'default' });

const all = Object.values(tellers);
const scripts = all.flatMap(({ name, tellings }) => tellings.map((script) => ({ name, ...script })));

it('gives each storyteller a name and a voice of their own', () => {
  expect(new Set(all.map(({ name }) => name)).size).toBe(all.length);
  expect(new Set(all.map(({ voice }) => voice)).size).toBe(all.length);
});

it.each(all)('$name can be read in English and in Hindi', ({ name }) => {
  const teller = { id: 'a', name, ai: true } as const;
  expect(tellerName(teller, 'en')).toMatch(/^[a-z ]+$/i);
  expect(tellerName(teller, 'hi')).toMatch(/\p{Script=Devanagari}/u);
  // A person who chose the same name keeps it as it is.
  expect(tellerName({ id: 'b', name }, 'en')).toBe(name);
});

it.each(scripts)('$name tells $story $part, which can be told', ({ story, part }) => {
  const section = books[`../../stories/${story}/book.json`]?.sections.find(({ n }) => n === part);
  expect(section?.tellable).toBe(true);
});

it.each(scripts)('$name says in the answer to $story $part that a computer is talking', ({ answer }) => {
  expect(answer.join(' ')).toMatch(/AI/);
});
