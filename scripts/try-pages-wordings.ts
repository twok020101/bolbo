// Not to be merged. Three wordings of the page question in every language.
//   node --env-file=../.env scripts/try-pages-wordings.ts <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sentencesOf } from '../shared/book.ts';
import { isLanguage, LANGUAGES, type Language } from '../shared/languages.ts';
import { countWords } from '../shared/sentences.ts';
import type { Cue } from '../shared/story.ts';
import { askInLines, MODELS } from '../worker/paid/sarvam.ts';
import { type BookLine, howToSayIt } from '../worker/prompts.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf, read } from './looks.ts';

const [folder = ''] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const WAIT = 1100;
const PIECES = [
  ['alice', 101, 0],
  ['alice', 101, 1],
  ['alice', 101, 2],
  ['sherlock-holmes', 101, 0],
  ['shatranj-ke-khiladi', 101, 0],
] as const;

function pieceOf(id: string, which: number): BookLine[] {
  const pieces: BookLine[][] = [[]];
  let words = 0;
  for (const [block, each] of readBlocks(id, 1).entries())
    for (const text of sentencesOf(each).map((one) => one.trim())) {
      if (!/\p{L}/u.test(text)) continue;
      words += countWords(text);
      if (words > 350) {
        pieces.push([]);
        words = countWords(text);
      }
      pieces.at(-1)?.push({ text, block });
    }
  return pieces[which] ?? [];
}

const LETTERS = (name: string) =>
  ` Write every word in ${name} letters, also what stands in capitals. A name made of ordinary words, such as Red Queen, is translated by its meaning.`;
const WORDINGS: Record<string, { rule: boolean; ordinary: boolean }> = {
  now: { rule: false, ordinary: true },
  noWhite: { rule: false, ordinary: false }, // names of two ordinary words are not given at all
  letters: { rule: true, ordinary: true },
};
const ORDINARY = /^(White|Red|Mock|Mad|March|Time|Baker|Cheshire) /;

const sums: Record<string, Record<string, number>> = {};
const running: Promise<void>[] = [];
for (const [id, n, which] of PIECES) {
  const book = readBook(id);
  if (!book) throw new Error(id);
  const lines = pieceOf(id, which);
  const all = read<Cue>(`../stories/${id}/cue-${n}.json`).names;
  for (const lang of Object.keys(LANGUAGES).filter(isLanguage) as Language[]) {
    if (lang === book.lang) continue;
    for (const [wording, { rule, ordinary }] of Object.entries(WORDINGS)) {
      const names = all.filter(
        (name) =>
          !/^[a-z]/.test(name) &&
          (lang === 'hi' || lines.some(({ text }) => text.includes(name))) &&
          (ordinary || !ORDINARY.test(name)),
      );
      const question = howToSayIt(lines, lang, { title: book.title.en, before: '', names });
      if (rule)
        question.system = question.system.replace(
          '\nEach line is one',
          `${LETTERS(LANGUAGES[lang].name)}\nEach line is one`,
        );
      await new Promise((done) => setTimeout(done, WAIT));
      running.push(
        (async () => {
          sums[wording] ??= { asked: 0, failed: 0, missing: 0, english: 0 };
          const sum = sums[wording];
          sum.asked = (sum.asked ?? 0) + 1;
          try {
            const ticket = { key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(90_000) };
            const said = await askInLines(ticket, MODELS[0], question);
            const missing = said.filter((line) => !line).length;
            const english = lang === 'en' ? [] : (said.join(' ').match(/[A-Za-z]{2,}/g) ?? []);
            sum.missing = (sum.missing ?? 0) + missing;
            sum.english = (sum.english ?? 0) + english.length;
            writeFileSync(
              join(folder, `${id}-${which}-${lang}-${wording}.txt`),
              lines.map(({ text }, i) => `${text}\n${said[i] ?? '(missing)'}`).join('\n\n'),
            );
            console.log(
              `${id} ${which} ${lang} ${wording}: ${missing}/${lines.length} missing. ${english.join(' ')}`,
            );
          } catch (error) {
            sum.failed = (sum.failed ?? 0) + 1;
            console.log(`${id} ${which} ${lang} ${wording} FAILED ${error}`);
          }
        })(),
      );
    }
  }
}
await Promise.all(running);
console.log(JSON.stringify(sums, null, 2));
