// A trial: one sentence about each few pages, with the line that shows it, looked at by Prism.
//   node --env-file=.env scripts/try-moments.ts <folder> [sherlock-holmes-803-90]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chapterOf, sectionsIn, storyUntil } from '../shared/book.ts';
import type { Language } from '../shared/languages.ts';
import { chapterOfPart } from '../shared/retold.ts';
import type { Cue, Part } from '../shared/story.ts';
import { ask, chances, MODELS } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { spoken } from '../worker/prompts/recall.ts';
import { isItRight, whatMattered } from '../worker/prompts/so-far.ts';
import { Refused } from '../worker/refused.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf, read } from './looks.ts';
import { patiently } from './patiently.ts';

const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });
const ticket = (): Ticket => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });

const PLACES: [place: string, languages: Language[]][] = [
  ['alice-103-20', ['en', 'hi']],
  ['alice-701-20', ['en', 'mr']],
  ['sherlock-holmes-102-40', ['en', 'hi']],
  ['sherlock-holmes-201-24', ['en', 'hi']],
  ['sherlock-holmes-803-90', ['en', 'hi']],
  ['sherlock-holmes-805-185', ['en', 'hi']],
  ['hungry-stones-602-32', ['en', 'hi']],
  ['nasha-102-20', ['hi', 'en']],
  ['time-machine-201-20', ['en', 'ta']],
  ['shatranj-ke-khiladi-102-40', ['hi', 'en']],
  ['jungle-book-103-58', ['en', 'hi']],
  ['bade-bhai-sahab-3-6', ['hi', 'en']],
];
/** In letters. */
const PIECE = 2500;

/** The paragraphs of the section until there, in one piece or in two. */
function piecesUntil(id: string, n: number, paragraph: number, lang: Language) {
  const book = readBook(id);
  const section = book?.sections.find((section) => section.n === n);
  if (!book || !section) throw new Error(`There is no ${id} ${n}.`);
  const part = () => read<Part>(`../stories/${id}/part-${n}.json`);
  const all = book.lang
    ? readBlocks(id, chapterOf(n))
    : chapterOfPart(part(), {}, lang === 'hi' ? 'hi' : 'en').blocks;
  const next = sectionsIn(book, chapterOf(n)).find((other) => other.n === n + 1);
  const lines = all
    .slice(section.from[0], Math.min(paragraph, next?.from[0] ?? all.length))
    .map(({ t }) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const whole = lines.join('').length;
  const pieces: string[][] = [[]];
  let letters = 0;
  for (const line of lines) {
    if (whole > PIECE && pieces.length === 1 && letters > whole / 2) pieces.push([]);
    pieces.at(-1)?.push(line);
    letters += line.length;
  }
  const before = storyUntil(book, n)
    .slice(0, -1)
    .slice(-3)
    .flatMap(
      ({ n }) => read<Cue>(`../stories/${id}/${book.lang ? 'cue' : 'part'}-${n}.json`).soFar?.en ?? [],
    );
  return { title: book.title.en, pieces, before, teller: book.chapters[chapterOf(n) - 1]?.teller };
}

const report: string[] = [];
for (const [place, languages] of PLACES) {
  if (only.length && !only.includes(place)) continue;
  const [, id = '', n = '', paragraph = ''] = place.match(/^(.+)-(\d+)-(\d+)$/) ?? [];
  for (const lang of languages) {
    const { title, pieces, before, teller } = piecesUntil(id, Number(n), Number(paragraph), lang);
    report.push(`\n### ${place}, ${lang}\n\nOurs: ${before.join(' ')}\n`);
    for (const [i, lines] of pieces.entries()) {
      const question = whatMattered(title, { earlier: before.join(' ') || undefined, lines, teller }, lang);
      for (const model of MODELS) {
        const start = Date.now();
        try {
          const { line, says } = await patiently(() => ask(ticket(), model, question));
          const ms = Date.now() - start;
          const state = { lines: lines.join('\n'), sentence: says };
          const found = await patiently(() => chances(ticket(), state, isItRight));
          const numbers = Object.keys(isItRight).map((name, i) => `${name} ${found[i]?.toFixed(2)}`);
          report.push(
            `- piece ${i + 1} of ${pieces.length}, **${model}**, ${ms} ms, ${numbers.join(', ')}: ${spoken(says)}\n  - line ${line}: ${lines[line - 1]}`,
          );
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          report.push(`- piece ${i + 1} of ${pieces.length}, **${model}**: refused, ${error.message}`);
        }
      }
    }
    console.log(place, lang);
    writeFileSync(join(folder, 'moments.md'), report.join('\n'));
  }
}
