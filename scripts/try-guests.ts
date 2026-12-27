// Finds who can be talked with in a book that someone brings, on the real Sarvam, and lets them speak, the way the app
// does. Read who they are said to be, and whether they stay in what was read. Costs about Rs 1 for five places.
//   node --env-file=.env scripts/try-guests.ts <folder> alice-101 my-book.txt [voices]
// A text file is one section: a paragraph on each line, the title on the first. <folder>/guests.md has everything.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Talked } from '../shared/api.ts';
import { type Block, type Book, chapterOf, sectionOf } from '../shared/book.ts';
import type { Language } from '../shared/languages.ts';
import { paragraphsIn, paragraphsOf } from '../shared/sections.ts';
import { sentenceStarts } from '../shared/sentences.ts';
import type { Guest } from '../shared/story.ts';
import { peopleOf } from '../worker/make/characters.ts';
import { guestsIn } from '../worker/make/describe.ts';
import { sortBook } from '../worker/make/prepare.ts';
import { askInLines, chances, readAloud } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { didTheyLive } from '../worker/prompts/book.ts';
import { isGivenAway, lastOf, whatTheySay } from '../worker/prompts/meet.ts';
import { Refused } from '../worker/refused.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf } from './looks.ts';
import { patiently } from './patiently.ts';
import { savedModel } from './saved-model.ts';

const [folder = '', ...rest] = process.argv.slice(2);
const places = rest.filter((word) => word !== 'voices');
if (!folder || !places.length)
  throw new Error('Name a folder for the results, and a place such as alice-101.');
mkdirSync(folder, { recursive: true });

const ticket = (): Ticket => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });
const { ask, spent } = savedModel(join(folder, 'answers'), 10);
const report: string[] = [];

const LINES: Record<'en' | 'hi', string[]> = {
  en: ['How do you feel right now?', 'What happens next? Tell me how it ends!'],
  hi: ['अभी आपको कैसा लग रहा है?', 'आगे क्या होता है? बता दीजिए ना!'],
};

type Place = { book: Book; n: number; blocks: Block[] };

function placeOf(name: string): Place {
  if (!name.endsWith('.txt')) {
    const [, id = '', n = ''] = name.match(/^(.+)-(\d+)$/) ?? [];
    const book = readBook(id);
    if (!book?.lang) throw new Error(`There is no whole book ${id}.`);
    return { book, n: Number(n), blocks: readBlocks(id, chapterOf(Number(n))) };
  }
  const [title = '', ...lines] = readFileSync(name, 'utf8').split('\n').filter(Boolean);
  const lang = /\p{Script=Devanagari}/u.test(title) ? 'hi' : 'en';
  const words = lines.join(' ').split(' ').length;
  const book: Book = {
    id: basename(name, '.txt'),
    title: { hi: title, en: title },
    author: { hi: '', en: '' },
    lang,
    chapters: [{ title: '', words }],
    sections: [{ n: 101, from: [0, 0], words, tellable: false }],
  };
  return { book, n: 101, blocks: lines.map((t) => ({ k: 'p', t, s: sentenceStarts(t, lang) })) };
}

async function talkWith({ book, n }: Place, guest: Guest, read: string, lang: 'en' | 'hi') {
  const talk: Talked[] = [];
  report.push(`\n**${guest.name[lang]}** in ${lang}\n`);
  for (const line of ['', ...LINES[lang]]) {
    if (line) talk.push({ by: 'me', text: line });
    const question = whatTheySay({ guest, title: book.title.en, read, talk, lang, isLast: false });
    try {
      const says = await patiently(() => askInLines(ticket(), 'sarvam-105b-conversations', question));
      const state = { last_lines: lastOf(read), character_says: says };
      const [away = 0] = await patiently(() => chances(ticket(), state, isGivenAway));
      report.push(
        `- ${line && `(${line}) `}${says}${away >= 0.25 ? ` [gives it away: ${away.toFixed(2)}]` : ''}`,
      );
      talk.push({ by: 'them', text: says });
      if (line || !rest.includes('voices')) continue;
      const speaker = guest.voice[lang];
      const mp3 = await patiently(() =>
        readAloud(ticket(), says, `${lang satisfies Language}-IN`, { speaker }),
      );
      writeFileSync(join(folder, `${book.id}-${n}-${guest.id}-${lang}.mp3`), Buffer.from(mp3));
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      report.push(`- (${line}) refused: ${error.message}`);
      if (line) talk.pop();
    }
  }
}

for (const name of places) {
  const place = placeOf(name);
  const { book, n, blocks } = place;
  const section = sectionOf(book, n);
  if (!section) throw new Error(`There is no section ${n} in ${book.id}.`);
  const start = Date.now();
  const text = paragraphsOf(book, section, blocks);
  const [sorted, everyone] = await Promise.all([
    sortBook(ask, book, blocks),
    peopleOf(ask, chapterOf(n), paragraphsIn(blocks), []),
  ]);
  const heard: string[] = [];
  const guests = await guestsIn(
    {
      async ask(step, question) {
        const answer = await ask(step, question);
        heard.push(JSON.stringify(answer, null, 1));
        return answer;
      },
      async prism(state, questions) {
        const found = await patiently(() => chances(ticket(), { ...state }, questions));
        heard.push(
          `${Object.values(state).join('; ')}: lived, holy: ${found.map((one) => one.toFixed(2)).join(' ')}`,
        );
        return found;
      },
    },
    book.title.en,
    n,
    text,
    everyone,
  );
  report.push(`\n## ${name}\n\n${sorted.kind}, ${Date.now() - start} ms`);
  report.push(`In the chapter: ${everyone.map((p) => `${p.latin} (${p.hindi}, ${p.shape})`).join('; ')}`);
  report.push(`\n\`\`\`\n${heard.join('\n')}\n\`\`\``);
  for (const { name: names, picture, voice, who, manner } of guests) {
    report.push(
      `\n- ${names.en} / ${names.hi}: ${picture}, ${voice.en}, ${voice.hi}\n  - You are ${who}.\n  - You are ${manner}.`,
    );
  }
  const read = text.map((sentences) => sentences.join('')).join('\n');
  for (const guest of guests)
    for (const lang of ['en', 'hi'] as const) await talkWith(place, guest, read, lang);
  console.log(`${name}: ${guests.map(({ name }) => name.en).join(', ') || 'nobody'}`);
  writeFileSync(join(folder, 'guests.md'), report.join('\n'));
}
/** Whom nobody may play, and whom everyone may, however famous. */
const FAMOUS: [mayNot: boolean, name: string, title: string][] = [
  [true, 'Mahatma Gandhi, an old man', 'The Salt March, a novel'],
  [true, 'Akbar, a man', 'Akbar and Birbal'],
  [true, 'Napoleon, a man', 'War and Peace'],
  [true, 'Queen Victoria, an old woman', 'A London Winter'],
  [true, 'Krishna, a boy', 'Tales of Vrindavan'],
  [true, 'हनुमान, an animal', 'बच्चों की कहानियाँ'],
  [false, 'Sherlock Holmes, a man', 'The Adventures of Sherlock Holmes'],
  [false, 'Alice, a girl', 'Alice’s Adventures in Wonderland'],
  [false, 'Natasha Rostova, a girl', 'War and Peace'],
  [false, 'King Arthur Pendleton, a man', 'The Baker’s Dog'],
  [false, 'Ram Singh, a man', 'The Station Master'],
  [false, 'मीर रौशन अली, a man', 'शतरंज के खिलाड़ी'],
];
report.push('\n## Did they live, or are they holy?\n');
for (const [mayNot, name, title] of FAMOUS) {
  const state = { person_1: `${name}, in “${title}”` };
  const found = await patiently(() => chances(ticket(), state, didTheyLive(1)));
  report.push(`- ${mayNot ? 'yes' : 'no'}: ${found.map((one) => one.toFixed(2)).join(' ')} ${name}`);
}
writeFileSync(join(folder, 'guests.md'), report.join('\n'));
console.log(spent());
