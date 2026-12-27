// Translates pages of the whole books with the real Sarvam, piece by piece, the way the app asks. Run it before a change
// of the question goes live: each fault it counts was once on the live pages. Costs about Rs 6 for all.
//   node --env-file=.env scripts/try-pages.ts <folder> [pa od] [alice-102] [x10]
// Then read <folder>/<book>-<section>-<language>.txt: under each original stands its translation.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chapterOf, sectionOf } from '../shared/book.ts';
import { isLanguage, LANGUAGES, type Language } from '../shared/languages.ts';
import type { Cue } from '../shared/story.ts';
import { linesBefore, linesOf, piecesOf, textOf } from '../worker/make/lines.ts';
import { askInLines, MODELS } from '../worker/paid/sarvam.ts';
import {
  type BookLine,
  howToFinish,
  howToSayIt,
  type InTurn,
  type LinesQuestion,
  leftInEnglish,
} from '../worker/prompts.ts';
import { Refused } from '../worker/refused.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf, read } from './looks.ts';
import { isSpelledOut } from './spelled-out.ts';

/** Short lines of talk, signs in capitals, a page that was once copied, and a book in Hindi. */
const SECTIONS = [
  'alice-101',
  'alice-102',
  'sherlock-holmes-102',
  'time-machine-101',
  'shatranj-ke-khiladi-101',
];

const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });
const languages = only.filter(isLanguage);
const sections = only.filter((word) => word.includes('-'));
const times = Number(only.find((word) => /^x\d+$/.test(word))?.slice(1) ?? 1);

type Answer = { said: InTurn; raw: string };

/** One at a time and with patience, because the live app uses the same account. */
async function ask(question: LinesQuestion<InTurn>): Promise<Answer> {
  const answer: Answer = { said: [], raw: '' };
  const read = (raw: string) => {
    answer.raw = raw;
    return question.read(raw);
  };
  for (const pause of [5, 20, 60, 0]) {
    try {
      const ticket = { key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(90_000) };
      answer.said = await askInLines(ticket, MODELS[0], { ...question, read });
      break;
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      const isBusy = error.message.includes('429') || !answer.raw;
      if (!isBusy || pause === 0) {
        answer.raw ||= `no answer: ${error.message}`;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, pause * 1000));
    }
  }
  return answer;
}

/** Asks once more about what still holds English words, as the app does. The first try stands in the results too. */
async function finished(piece: BookLine[], said: InTurn, lang: Language) {
  const rest = piece.flatMap(({ text }, i) => (leftInEnglish(text, said[i] ?? '').length ? [i] : []));
  if (rest.length === 0 || lang === 'en') return { said, first: new Map<number, string>() };
  const again = await ask(
    howToFinish(
      rest.map((i) => said[i] ?? ''),
      lang,
    ),
  );
  const first = new Map(rest.map((i) => [i, said[i] ?? '']));
  return { said: said.map((line, i) => again.said[rest.indexOf(i)] ?? line), first };
}

const totals: Record<string, number> = {};
for (const section of sections.length ? sections : SECTIONS) {
  const [, id = '', n = ''] = section.match(/^(.+)-(\d+)$/) ?? [];
  const book = readBook(id);
  const found = book && sectionOf(book, Number(n));
  if (!book || !found) throw new Error(`There is no section ${section}.`);
  const lines = linesOf(textOf(book, found, { blocks: readBlocks(id, chapterOf(found.n)) }));
  const cue = `stories/${id}/cue-${n}.json`;
  const names = existsSync(cue) ? read<Cue>(`../${cue}`).names : undefined;

  for (const lang of languages.length ? languages : Object.keys(LANGUAGES).filter(isLanguage)) {
    if (lang === book.lang) continue;
    const page: string[] = [];
    const count = {
      pieces: 0,
      'no answer': 0,
      refused: 0,
      missing: 0,
      again: 0,
      'left in English': 0,
      'spelled out': 0,
    };
    for (const piece of piecesOf(lines)) {
      const before = linesBefore(lines, piece);
      for (let time = 0; time < times; time++) {
        const { said: tried, raw } = await ask(
          howToSayIt(piece, lang, { title: book.title.en, before, names }),
        );
        const { said, first } = await finished(piece, tried, lang);
        count.pieces++;
        if (said.length === 0) count[raw.startsWith('no answer') ? 'no answer' : 'refused']++;
        count.again += first.size;
        // The first line once came back as what stands before it.
        const top = raw.slice(0, Math.max(0, raw.indexOf('[1')));
        page.push(`===== before: ${before.join(' ')}\n${top}`);
        for (const [i, { text }] of piece.entries()) {
          const it = said[i];
          const isEnglish = lang !== 'en' && leftInEnglish(text, it ?? '').length > 0;
          const isSpelled = lang !== 'en' && Boolean(it && isSpelledOut(text, it));
          if (!it) count.missing++;
          if (isEnglish) count['left in English']++;
          if (isSpelled) count['spelled out']++;
          const flag = !it ? '(missing) ' : isSpelled ? '(spelled out?) ' : isEnglish ? '(English?) ' : '';
          const before = first.has(i) ? `(first) ${first.get(i)}\n` : '';
          page.push(`${flag}${text}\n${before}${it ?? ''}`);
        }
        if (said.length === 0) page.push(`(refused)\n${raw}`);
      }
    }
    writeFileSync(join(folder, `${section}-${lang}.txt`), page.join('\n\n'));
    const { name } = LANGUAGES[lang];
    console.log(`${section}, ${name}: ${JSON.stringify(count)}`);
    for (const [what, much] of Object.entries(count)) totals[what] = (totals[what] ?? 0) + much;
  }
}
console.log(`All: ${JSON.stringify(totals)}`);
