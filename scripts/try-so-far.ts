// Asks the real Sarvam what happened in our books until some paragraph, the way the app does. Read the answers before a
// change of the question goes live: they may tell nothing of what comes later. About Rs 3 for all.
//   node --env-file=.env scripts/try-so-far.ts <folder> [alice-201-12]
// A place is a book, a section and a paragraph of its chapter. <folder>/so-far.md has every answer by both models.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chapterOf, sectionsIn, storyUntil } from '../shared/book.ts';
import type { Language } from '../shared/languages.ts';
import { chapterOfPart } from '../shared/retold.ts';
import type { Part } from '../shared/story.ts';
import { ask, MODELS } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { spoken } from '../worker/prompts/recall.ts';
import { inOneText, whatHappened } from '../worker/prompts/so-far.ts';
import { Refused } from '../worker/refused.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf, read } from './looks.ts';
import { patiently } from './patiently.ts';

const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

const ticket = (): Ticket => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });

const PLACES: [place: string, languages: Language[]][] = [
  ['alice-102-11', ['en', 'hi']],
  ['alice-201-12', ['en', 'ta']],
  ['alice-701-10', ['en', 'mr']],
  ['sherlock-holmes-102-40', ['en', 'hi']],
  ['sherlock-holmes-803-90', ['en', 'hi']],
  ['sherlock-holmes-201-24', ['en', 'hi']],
  ['hungry-stones-602-32', ['en', 'hi']],
  ['nasha-102-20', ['hi', 'en']],
  ['time-machine-201-6', ['en', 'bn']],
  ['shatranj-ke-khiladi-102-40', ['hi', 'en']],
  ['kabuliwala-3-9', ['hi', 'en']],
  ['bade-bhai-sahab-3-6', ['hi', 'en']],
];

const SECTIONS = 6;
const LAST = 700;

/** As `worker/make/so-far.ts` reads it. */
function readUntil(id: string, n: number, paragraph: number, lang: Language) {
  const book = readBook(id);
  if (!book?.sections.some((section) => section.n === n)) throw new Error(`There is no ${id} ${n}.`);
  const paragraphs = storyUntil(book, n)
    .slice(-SECTIONS)
    .flatMap((section) => {
      const all = book.lang
        ? readBlocks(id, chapterOf(section.n))
        : chapterOfPart(
            read<Part>(`../stories/${id}/part-${section.n}.json`),
            {},
            lang === 'hi' ? 'hi' : 'en',
          ).blocks;
      const next = sectionsIn(book, chapterOf(section.n)).find(({ n }) => n === section.n + 1);
      const to = section.n === n ? paragraph : (next?.from[0] ?? all.length);
      return all
        .slice(section.from[0], to)
        .map(({ t }) => t.replace(/\s+/g, ' ').trim())
        .filter(Boolean);
    });
  const teller = book.chapters[chapterOf(n) - 1]?.teller;
  return { title: book.title.en, text: paragraphs.join('\n').slice(-30_000), teller };
}

const report: string[] = [];
for (const [place, languages] of PLACES) {
  if (only.length && !only.includes(place)) continue;
  const [, id = '', n = '', paragraph = ''] = place.match(/^(.+)-(\d+)-(\d+)$/) ?? [];
  for (const lang of languages) {
    const { title, text, teller } = readUntil(id, Number(n), Number(paragraph), lang);
    const question = whatHappened(title, { read: text, last: text.slice(-LAST), teller }, lang);
    report.push(`\n### ${place}, ${lang}, ${text.length} letters\n\nEnds with: …${text.slice(-250)}\n`);
    // One after the other, because the live app uses the same account.
    for (const model of MODELS) {
      const start = Date.now();
      try {
        const told = await patiently(() => ask(ticket(), model, question));
        report.push(`- **${model}**, ${Date.now() - start} ms: ${spoken(inOneText(told))}`);
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        report.push(`- **${model}**: refused, ${error.message}`);
      }
    }
    console.log(place, lang);
    writeFileSync(join(folder, 'so-far.md'), report.join('\n'));
  }
}
