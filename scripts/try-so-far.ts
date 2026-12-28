// Asks the real Sarvam what mattered in the last sections until some paragraph, the way the app does in a book that
// someone brought. Our own books stand in for one: for them the app has our own words, which are put before the answers.
// Read the answers before a change of the question goes live. About Rs 3 for all.
//   node --env-file=.env scripts/try-so-far.ts <folder> [alice-201-12]
// A place is a book, a section and a paragraph of its chapter. <folder>/so-far.md has every answer by both models.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chapterOf, sectionsIn, storyUntil } from '../shared/book.ts';
import type { Language } from '../shared/languages.ts';
import type { Cue } from '../shared/story.ts';
import { ask, chances, MODELS } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { spoken } from '../worker/prompts/recall.ts';
import {
  inOneText,
  isItRight,
  isToldByI,
  isWorthHearing,
  lastFew,
  pagesOf,
  whatMattered,
} from '../worker/prompts/so-far.ts';
import { Refused } from '../worker/refused.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf, read } from './looks.ts';
import { patiently } from './patiently.ts';

const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

const ticket = (): Ticket => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });

const PLACES: [place: string, languages: Language[]][] = [
  ['alice-301-14', ['en', 'hi']],
  ['sherlock-holmes-805-185', ['en', 'hi']],
  ['sherlock-holmes-203-90', ['en', 'ta']],
  ['hungry-stones-603-45', ['en', 'bn']],
  ['jungle-book-105-90', ['en', 'hi']],
  ['time-machine-301-8', ['en', 'mr']],
  ['nasha-104-50', ['hi', 'en']],
  ['shatranj-ke-khiladi-104-85', ['hi', 'en']],
  ['bade-bhai-sahab-original-103-15', ['hi', 'en']],
];

const SECTIONS = 4;

/** As `worker/make/so-far.ts` reads it. */
function readUntil(id: string, n: number, paragraph: number) {
  const book = readBook(id);
  if (!book?.sections.some((section) => section.n === n)) throw new Error(`There is no ${id} ${n}.`);
  const story = storyUntil(book, n);
  const sections = story.slice(-SECTIONS).map((section) => {
    const all = readBlocks(id, chapterOf(section.n));
    const next = sectionsIn(book, chapterOf(section.n)).find(({ n }) => n === section.n + 1);
    const end = next?.from[0] ?? all.length;
    return all
      .slice(section.from[0], section.n === n ? Math.min(paragraph, end) : end)
      .map(({ t }) => t.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  });
  const ours = story
    .slice(0, -1)
    .flatMap((section) => read<Cue>(`../stories/${id}/cue-${section.n}.json`).soFar ?? []);
  return { title: book.title.en, sections, ours: lastFew(ours) };
}

const report: string[] = [];
const note = (line: string) => report.push(line);
for (const [place, languages] of PLACES) {
  if (only.length && !only.includes(place)) continue;
  const [, id = '', n = '', paragraph = ''] = place.match(/^(.+)-(\d+)-(\d+)$/) ?? [];
  const { title, sections, ours } = readUntil(id, Number(n), Number(paragraph));
  for (const lang of languages) {
    note(`\n### ${place}, ${lang}\n\nOur own words: ${ours.map(({ en }) => en).join(' ')}\n`);
    const heard: string[] = [];
    const byI = isToldByI(sections.flat().join('\n'));
    for (const [i, pages] of pagesOf(sections).entries()) {
      const question = whatMattered(title, pages, lang, byI);
      let isHeard = false;
      const models = lang === 'en' || lang === 'hi' ? MODELS : MODELS.toReversed();
      // One after the other, because the live app uses the same account.
      for (const model of models) {
        try {
          const { line, says } = await patiently(() => ask(ticket(), model, question));
          const state = { lines: [...pages.before, ...pages.lines].join('\n'), sentence: says };
          const found = await patiently(() => chances(ticket(), state, isItRight));
          const isRight = isWorthHearing(found);
          if (isRight && !isHeard) heard.push(spoken(says));
          isHeard ||= isRight;
          const numbers = Object.keys(isItRight).map((name, i) => `${name} ${found[i]?.toFixed(2)}`);
          note(`- ${i + 1}, **${model}**, ${numbers.join(', ')}${isRight ? '' : ', OUT'}: ${spoken(says)}`);
          note(`  - line ${line}: ${pages.lines[line - 1]?.slice(0, 400)}`);
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          note(`- ${i + 1}, **${model}**: refused, ${error.message}`);
        }
      }
    }
    note(`\n**They hear:** ${inOneText(heard) || 'nothing'}`);
    console.log(place, lang);
    writeFileSync(join(folder, 'so-far.md'), report.join('\n'));
  }
}
