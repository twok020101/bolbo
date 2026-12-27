// Puts a whole book on the shelf: node scripts/add-book.ts <file.epub> <id>
// Without an id it only says what is in the file.
// It opens the file with the importer that people use in the app, and writes stories/<id>/. Describe the book below
// first: what a file says about itself is often wrong. Its sections can only be read until their cue-N.json exists.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import type { Block, Book } from '../shared/book.ts';
import { cutBook, type Kind, sectionWords } from '../shared/sections.ts';
import { sentenceStarts } from '../shared/sentences.ts';
import type { Both } from '../shared/story.ts';
import { writeBook } from './book-files.ts';
import { openImporter } from './importer.ts';
import { misprints } from './misprints.ts';

type About = {
  title: Both;
  author: Both;
  kind: Kind;
  original: NonNullable<Book['original']>;
  /** Of a collection, only the stories with these names. */
  only?: string[];
};

const freeLibrary: Both = {
  hi: 'पूरी किताब, पुरानी किताबों की एक मुफ़्त लाइब्रेरी से',
  en: 'The whole book, from a free library of old books',
};
const wikisource: Both = { hi: 'पूरी कहानी, विकिस्रोत से', en: 'The whole story, from Wikisource' };
const premchand: Both = { hi: 'मुंशी प्रेमचंद', en: 'Munshi Premchand' };

const books: Record<string, About> = {
  alice: {
    title: { hi: 'आश्चर्यलोक में एलिस', en: 'Alice’s Adventures in Wonderland' },
    author: { hi: 'लुईस कैरोल', en: 'Lewis Carroll' },
    kind: 'children',
    original: { url: 'https://www.gutenberg.org/ebooks/11', label: freeLibrary },
  },
  'time-machine': {
    title: { hi: 'टाइम मशीन', en: 'The Time Machine' },
    author: { hi: 'एच. जी. वेल्स', en: 'H. G. Wells' },
    kind: 'story',
    original: { url: 'https://www.gutenberg.org/ebooks/35', label: freeLibrary },
  },
  'sherlock-holmes': {
    title: { hi: 'शरलॉक होम्स के कारनामे', en: 'The Adventures of Sherlock Holmes' },
    author: { hi: 'आर्थर कॉनन डॉयल', en: 'Arthur Conan Doyle' },
    kind: 'story',
    original: { url: 'https://www.gutenberg.org/ebooks/1661', label: freeLibrary },
  },
  'bade-bhai-sahab-original': {
    title: { hi: 'बड़े भाई साहब', en: 'Bade Bhai Sahab' },
    author: premchand,
    kind: 'story',
    original: { url: encodeURI('https://hi.wikisource.org/wiki/बड़े_भाई_साहब'), label: wikisource },
  },
  'shatranj-ke-khiladi': {
    title: { hi: 'शतरंज के खिलाड़ी', en: 'Shatranj ke Khiladi' },
    author: premchand,
    kind: 'story',
    original: { url: encodeURI('https://hi.wikisource.org/wiki/शतरंज_के_खिलाड़ी'), label: wikisource },
  },
};

function stop(why: string): never {
  console.error(why);
  process.exit(1);
}

/** Corrects the misprints of the person or program that typed the book. */
function corrected(chapters: Block[][], id: string, lang: string): Block[][] {
  let text = chapters.map((blocks) => blocks.map(({ t }) => t));
  for (const [wrong, right] of misprints[id] ?? []) {
    let found = 0;
    text = text.map((blocks) =>
      blocks.map((t) => {
        const parts = t.split(wrong);
        found += typeof wrong === 'string' ? parts.length - 1 : Number(t.search(wrong) >= 0);
        return t.replace(wrong, right);
      }),
    );
    if (found === 0 || (typeof wrong === 'string' && found > 1)) stop(`Found ${found} times: ${wrong}`);
  }
  return chapters.map((blocks, i) =>
    blocks.flatMap((block, j) => {
      const now = text[i]?.[j] ?? block.t;
      return now === block.t ? [block] : now.split('\n').map((t) => withText(block, t, lang));
    }),
  );
}

function withText({ k, em }: Block, t: string, lang: string): Block {
  if (em) stop(`Correcting this would move its italics: ${t}`);
  const s = sentenceStarts(t, lang);
  return { k, t, ...(s.length > 1 && { s }) };
}

async function openFile(file: string) {
  const browser = await chromium.launch();
  const open = await openImporter(await browser.newPage());
  const { book, refused } = await open(file);
  await browser.close();
  return book ?? stop(`The importer refused it: ${refused}`);
}

const [file, id] = process.argv.slice(2);
if (!file) stop('Which book? node scripts/add-book.ts <file.epub> <id>');
if (!id) {
  const { title, author, lang, chapters } = await openFile(file);
  console.log(`${title}, ${author}, ${lang}`);
  for (const { title, words, blocks } of chapters)
    console.log(`${words} words: ${title}\n    ${blocks[0]?.t.slice(0, 100)}`);
  process.exit();
}
const about = books[id];
if (!about) stop(`Describe "${id}" in this script first. It knows ${Object.keys(books).join(', ')}.`);
const folder = `stories/${id}`;
if (existsSync(`${folder}/book.json`)) {
  const old: Book = JSON.parse(readFileSync(`${folder}/book.json`, 'utf8'));
  if (old.sections.some(({ tellable }) => tellable)) {
    stop('People can tell parts of this book already. Cutting it again would move them.');
  }
  for (const n of old.chapters.keys()) rmSync(`${folder}/chapter-${n + 1}.json`, { force: true });
}

const { lang, chapters: all } = await openFile(file);
const { only } = about;
const missing = only?.filter((title) => !all.some((chapter) => chapter.title === title)) ?? [];
if (missing.length > 0) stop(`Not in this file: ${missing.join(', ')}`);
const chosen = only ? all.filter(({ title }) => only.includes(title)) : all;
const texts = corrected(
  chosen.map(({ blocks }) => blocks),
  id,
  lang,
);
const words = chosen.reduce((sum, chapter) => sum + chapter.words, 0);
const { sections } = cutBook(
  texts.map((blocks) => ({ blocks })),
  sectionWords(words, about.kind),
);
const inChapter = (n: number) => sections.filter((section) => Math.floor(section.n / 100) === n);
const isStory = (title: string) => Object.values(about.title).includes(title);
const chapters: Book['chapters'] = chosen.map(({ title }, i) => ({
  // A story that is a whole book has one chapter, with the same name.
  title: isStory(title) ? '' : title,
  words: inChapter(i + 1).reduce((sum, section) => sum + section.words, 0),
}));

mkdirSync(folder, { recursive: true });
let size = 0;
for (const [i, blocks] of texts.entries()) {
  // One block on each line, so that a change is easy to see.
  const json = `{"blocks":[\n${blocks.map((block) => JSON.stringify(block)).join(',\n')}\n]}\n`;
  size += Buffer.byteLength(json);
  writeFileSync(`${folder}/chapter-${i + 1}.json`, json);
}
const { title, author, original } = about;
writeBook({ id, title, author, lang, original, chapters, sections });
console.log(
  `${folder}: ${chapters.length} chapters, ${sections.length} sections, ${words} words, ${Math.round(size / 1000)} KB`,
);
