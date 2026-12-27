// Has the beginning of every book on the shelf read aloud before anyone asks, through an app that is running, so that
// Listen starts at once. What is there already costs nothing. The rest is paid from the app's own pot for reading aloud:
// about Rs 15 for one language.
//   node scripts/read-ahead.ts <address> [en hi ta] [x4]
// Without a language it takes the book's own, English and Hindi. `x4` is how many pieces of each book.
import type { TranslatedSection } from '../shared/api.ts';
import { chapterOf, sentencesOf } from '../shared/book.ts';
import { breathsOf } from '../shared/breaths.ts';
import { isLanguage, type Language } from '../shared/languages.ts';
import { chapterOfPart } from '../shared/retold.ts';
import type { Part } from '../shared/story.ts';
import { textOf } from '../worker/make/lines.ts';
import { paragraphsOf } from '../worker/make/narrator.ts';
import { readBlocks, readBook } from './book-files.ts';
import { read } from './looks.ts';

const BOOKS = [
  'alice',
  'sherlock-holmes',
  'time-machine',
  'bade-bhai-sahab',
  'bade-bhai-sahab-original',
  'shatranj-ke-khiladi',
  'kabuliwala',
];

const [address = '', ...only] = process.argv.slice(2);
if (!address.startsWith('http')) throw new Error('Name the address of the app.');
const languages = only.filter(isLanguage);
const most = Number(only.find((word) => /^x\d+$/.test(word))?.slice(1) ?? 4);

const send = (path: string, body: object = {}, cookie = '') =>
  fetch(new URL(`/api${path}`, address), {
    method: 'POST',
    headers: { origin: new URL(address).origin, 'content-type': 'application/json', cookie },
    body: JSON.stringify(body),
  });

const joined = await send('/me');
const cookie = joined.headers.get('set-cookie')?.split(';')[0] ?? '';
if (!joined.ok || !cookie) throw new Error(`The app doesn't let us in: ${joined.status}`);

/** The first section of a book as it stands on the page in `lang`. Undefined when it can't be read in it. */
async function firstPage(id: string, lang: Language) {
  const book = readBook(id);
  const section = book?.sections[0];
  if (!book || !section) throw new Error(`There is no book ${id}.`);
  const { n, from } = section;
  if (!book.lang) {
    if (lang !== 'hi' && lang !== 'en') return;
    const part = read(`../stories/${id}/part-${n}.json`) as Part;
    return { n, from, blocks: chapterOfPart(part, {}, lang).blocks.map(sentencesOf) };
  }
  const blocks = readBlocks(id, chapterOf(n));
  const who = blocks.slice(from[0]).map((block) => block.who);
  if (lang === book.lang) return { n, from, blocks: textOf(book, section, { blocks }), who };
  const answer = await send(`/books/${id}/sections/${n}/${lang}`, {}, cookie);
  if (!answer.ok) throw new Error(`${id} in ${lang}: ${answer.status}`);
  const translated = (await answer.json()) as TranslatedSection;
  return { n, from: translated.from, blocks: translated.blocks, who };
}

async function readAhead(id: string, lang: Language) {
  const page = await firstPage(id, lang);
  if (!page) return;
  const times: string[] = [];
  for (const { pieces } of breathsOf(paragraphsOf(page)).slice(0, most)) {
    const [block, sentence, letter] = pieces[0]?.at ?? [0, 0, 0];
    const start = Date.now();
    const where = `/books/${id}/sections/${page.n}/aloud`;
    const answer = await send(where, { block, sentence, letter, lang }, cookie);
    await answer.arrayBuffer();
    times.push(answer.ok ? `${((Date.now() - start) / 1000).toFixed(1)} s` : `failed (${answer.status})`);
  }
  console.log(id, lang, times.join(', '));
}

// Two at once, which is what Sarvam takes without refusing while others use the app.
const todo = BOOKS.flatMap((id) => {
  const own = readBook(id)?.lang ?? '';
  const usual: Language[] = isLanguage(own) ? [own, 'en', 'hi'] : ['en', 'hi'];
  return [...new Set(languages.length ? languages : usual)].map((lang) => () => readAhead(id, lang));
});
const next = async () => {
  for (let job = todo.shift(); job; job = todo.shift())
    await job().catch((error: Error) => console.log(error.message));
};
await Promise.all([next(), next()]);
