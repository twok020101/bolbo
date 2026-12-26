// Tries every language of shared/languages.ts on a page of a book, with the real Sarvam: the first 350 words of three
// books, asked for the way the app asks. Costs about Re 1 for all.
//   node --env-file=.env scripts/try-pages.ts <folder> [pa od]
// Then read <folder>/<book>-<language>.txt: under each original stands its translation.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sentencesOf } from '../shared/book.ts';
import { isLanguage, LANGUAGES } from '../shared/languages.ts';
import { countWords } from '../shared/sentences.ts';
import type { Cue } from '../shared/story.ts';
import { askInLines, MODELS } from '../worker/paid/sarvam.ts';
import { type BookLine, howToSayIt } from '../worker/prompts.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf, read } from './looks.ts';

const BOOKS = [
  ['alice', 101],
  ['sherlock-holmes', 101],
  ['shatranj-ke-khiladi', 101],
] as const;
/** The app puts no more in one question. */
const MOST_WORDS = 350;

const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

const ticket = () => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(90_000) });

function firstPiece(id: string): BookLine[] {
  let words = 0;
  return readBlocks(id, 1)
    .flatMap((block, i) => sentencesOf(block).map((text) => ({ text: text.trim(), block: i })))
    .filter(({ text }) => {
      words += countWords(text);
      return words <= MOST_WORDS && /\p{L}/u.test(text);
    });
}

for (const [id, n] of BOOKS) {
  const book = readBook(id);
  if (!book) throw new Error(`There is no book ${id}.`);
  const lines = firstPiece(id);
  const names = read<Cue>(`../stories/${id}/cue-${n}.json`).names.filter((name) => !/^[a-z]/.test(name));
  for (const lang of Object.keys(LANGUAGES).filter(isLanguage)) {
    if (lang === book.lang || (only.length && !only.includes(lang))) continue;
    const { name } = LANGUAGES[lang];
    const start = performance.now();
    try {
      const question = howToSayIt(lines, lang, { title: book.title.en, before: '', names });
      const said = await askInLines(ticket(), MODELS[0], question);
      const missing = said.filter((line) => !line).length;
      const english = lang === 'en' ? [] : (said.join(' ').match(/[A-Za-z]{2,}/g) ?? []);
      writeFileSync(
        join(folder, `${id}-${lang}.txt`),
        lines.map(({ text }, i) => `${text}\n${said[i] ?? '(missing)'}`).join('\n\n'),
      );
      const secs = ((performance.now() - start) / 1000).toFixed(1);
      console.log(
        `${id}, ${name}: ${missing} of ${lines.length} missing, ${secs} s. English: ${english.join(' ')}`,
      );
    } catch (error) {
      process.exitCode = 1;
      console.log(`${id}, ${name} FAILED. ${error}`);
    }
  }
}
