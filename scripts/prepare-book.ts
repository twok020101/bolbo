// Makes the sections of a book tellable: 105B says where they end, who is in them, what happens and what to ask.
//   node --env-file=../.env scripts/prepare-book.ts <id> [chapters]     such as alice 2-4,7. Without them, the whole book
//   --most 5            stops before it has cost more than this, in rupees
//   --answers <folder>  where the replies are kept. A second run pays only for what isn't there
//   --dry               made-up answers, no key, nothing is written: shows how many questions it would be
// Sections that can be told already stay as they are. Read the questions it prints: they are the weakest part.
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { sectionsIn } from '../shared/book.ts';
import { canBeTold, prepareChapter, sortBook } from '../worker/make/prepare.ts';
import type { AskModel } from '../worker/prompts/book.ts';
import { readBlocks, readBook, readPeople, writeBook, writeReady } from './book-files.ts';
import { madeUpModel } from './made-up-model.ts';
import { rupeesFor, savedModel } from './saved-model.ts';

function stop(why: string): never {
  console.error(why);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    most: { type: 'string', default: '5' },
    answers: { type: 'string' },
    dry: { type: 'boolean', default: false },
  },
});
const [id, wanted] = positionals;
if (!id) stop('Which book? node --env-file=../.env scripts/prepare-book.ts <id> [chapters]');
const found = readBook(id);
if (!found?.lang) stop(`There is no whole book in stories/${id}.`);
let book = found;
const most = Number(values.most);
if (!(most > 0)) stop('--most is in rupees.');

/** "2-4,7" is 2, 3, 4 and 7. */
function chaptersIn(text: string): number[] {
  return text.split(',').flatMap((range) => {
    const [from = Number.NaN, to = from] = range.split('-').map(Number);
    if (!(from >= 1 && to >= from && to <= book.chapters.length))
      stop(`"${range}" is not in this book. It has ${book.chapters.length} chapters.`);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
}
const chapters = chaptersIn(wanted ?? `1-${book.chapters.length}`);
if (chapters.every((chapter) => sectionsIn(book, chapter).every(({ tellable }) => tellable)))
  stop('All of this can be told already.');

/** From real replies: how many letters are in a token, and how many tokens of the ones we allow are used. */
const LETTERS_A_TOKEN = book.lang === 'en' ? 4.5 : 3.6;
const USED = 0.5;

function dryModel() {
  let asked = 0;
  let rupees = 0;
  const ask: AskModel = (step, question) => {
    asked++;
    const letters = question.system.length + JSON.stringify(question.said).length;
    rupees += rupeesFor(letters / LETTERS_A_TOKEN, question.tokens * USED);
    return madeUpModel(step, question);
  };
  return { ask, spent: () => `${asked} questions, about Rs ${rupees.toFixed(2)}` };
}

// Outside the repo: it is public, and these are hundreds of files.
const folder = resolve(values.answers ?? join(homedir(), 'bolbo-answers', id));
if (`${folder}${sep}`.startsWith(`${process.cwd()}${sep}`)) stop('Keep the replies outside the repo.');
const { ask, spent } = values.dry ? dryModel() : savedModel(folder, most);

const sorted = await sortBook(ask, book, readBlocks(id, 1));
console.log(`${book.title.en}: ${sorted.kind}, for ${sorted.readers}`);
if (!canBeTold(sorted)) stop('A holy book is only for reading.');

let people = readPeople(id);
try {
  for (const chapter of chapters) {
    const made = await prepareChapter(ask, book, chapter, readBlocks(id, chapter), sorted, people);
    const others = book.sections.filter(({ n }) => Math.floor(n / 100) !== chapter);
    book = { ...book, sections: [...others, ...made.sections].sort((a, b) => a.n - b.n) };
    for (const { latin, hindi, shape } of made.people.slice(people.length))
      console.log(`  new: ${latin}, ${hindi}, ${shape}`);
    ({ people } = made);
    for (const { n, cue } of made.ready) console.log(`  ${n}: ${cue.question.en}\n       ${cue.question.hi}`);
    if (values.dry) continue;
    // After each chapter, so that nothing is lost when it stops.
    writeReady(id, people, made.ready);
    writeBook(book);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
console.log(
  `${book.sections.filter(({ tellable }) => tellable).length} of ${book.sections.length} sections can be told. ${spent()}`,
);
if (!values.dry) console.log(`The replies are in ${folder}`);
