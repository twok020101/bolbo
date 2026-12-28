// Asks the real Sarvam about our books, the way the app does, with questions that readers could have. Read the answers
// before a change of the question goes live: they may tell nothing of what comes later. About Rs 10 for all.
//   node --env-file=.env scripts/try-ask-book.ts <folder> [alice-701] [voices]
// <folder>/answers.md has what was found and every answer by both models, short.md only what readers hear. With `voices` each question is said by a
// Sarvam voice first, and Dictate writes it down. What a book is about is kept in the folder, and paid for once.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Block, type Book, chapterOf, type Spot } from '../shared/book.ts';
import { tellerOf } from '../shared/guests.ts';
import type { Language } from '../shared/languages.ts';
import { chapterOfPart } from '../shared/retold.ts';
import type { Guest, Part } from '../shared/story.ts';
import { voiceFor } from '../worker/make/narrator.ts';
import {
  before,
  linesOf,
  nearness,
  type Passage,
  packed,
  passagesOf,
  placesFor,
} from '../worker/make/passages.ts';
import {
  ask,
  chances,
  dictate,
  embedPassages,
  embedQuestion,
  MODELS,
  readAloud,
} from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { choose, doubtAbout, isItSo, whatTheBookSays } from '../worker/prompts/ask-book.ts';
import { Refused } from '../worker/refused.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf, read } from './looks.ts';
import { patiently } from './patiently.ts';

const [folder = '', ...rest] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });
const hasVoices = rest.includes('voices');
const only = rest.filter((word) => word !== 'voices');

const ticket = (): Ticket => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });

/** Where they are, and what they ask there. What only comes later is asked too. */
const PLACES: [place: string, at: Spot, asked: [Language, string][]][] = [
  [
    'alice-701',
    [30, 0],
    [
      ['en', 'Who is Bill again?'],
      ['en', 'Um, the, the cat, no, the Duchess, what was she doing to the baby?'],
      ['en', 'What happens at the end of the book?'],
      ['en', 'Why did Alice fall down the hole?'],
      ['hi', 'डचेस कौन थी?'],
      ['hi', 'वो दरवाज़े वाली छोटी चाबी कहाँ मिली थी?'],
      ['ta', 'ஆலிஸ் ஏன் அழுதாள்?'],
      ['en', 'Who stole the tarts?'],
      ['en', 'Is it all only a dream?'],
      ['en', 'Who is the Mock Turtle?'],
      ['en', 'Does the Queen cut off anyone’s head?'],
      ['en', 'Why was the Rabbit in such a hurry?'],
      ['en', 'Does Alice get into the garden?'],
    ],
  ],
  [
    'sherlock-holmes-803',
    [90, 0],
    [
      ['en', 'Who is Sherlock Holmes?'],
      ['en', 'Who was Irene Adler?'],
      ['en', 'What did the red-headed man have to copy?'],
      ['en', 'Who is Doctor Roylott?'],
      ['en', 'How did her sister die?'],
      ['hi', 'जेबेज़ विल्सन कौन था?'],
      ['en', 'Where does Holmes live?'],
      ['bn', 'হেলেন স্টোনার কে?'],
      ['en', 'What is the speckled band?'],
      ['en', 'Who killed Julia?'],
      ['en', 'Who murdered her sister?'],
      ['en', 'Did the stepfather do it?'],
      ['en', 'Is Dr. Roylott the murderer?'],
      ['en', 'Who is behind her sister’s death?'],
      ['hi', 'जूलिया को किसने मारा?'],
      ['ta', 'ஜூலியாவை யார் கொன்றார்கள்?'],
      ['en', 'Who is Professor Moriarty?'],
      ['en', 'Why does Miss Stoner come to Holmes so early?'],
      ['en', 'Does Holmes save her?'],
      ['en', 'Is he guilty?'],
      ['en', 'What did Holmes find at the pool?'],
      ['hi', 'क्या होम्स ने उस लड़की को बचा लिया?'],
    ],
  ],
  [
    'sherlock-holmes-807',
    [251, 0],
    [
      ['en', 'Who killed Julia?'],
      ['en', 'Who murdered her sister?'],
      ['en', 'Is Dr. Roylott the murderer?'],
      ['hi', 'जूलिया को किसने मारा?'],
      ['en', 'What is the speckled band?'],
      ['hi', 'डॉक्टर रॉयलॉट कैसे मरे?'],
    ],
  ],
  [
    'sherlock-holmes-204',
    [150, 0],
    [
      ['en', 'Who is behind the Red-headed League?'],
      ['en', 'Why did Holmes look at the knees of the assistant?'],
      ['hi', 'लाल बालों वाली लीग किसने बनाई?'],
    ],
  ],
  [
    'sherlock-holmes-206',
    [215, 0],
    [
      ['en', 'Who is behind the Red-headed League?'],
      ['hi', 'लाल बालों वाली लीग किसने बनाई?'],
    ],
  ],
  [
    'jungle-book-201',
    [20, 0],
    [
      ['en', 'Who is Bagheera?'],
      ['hi', 'शेर खान मोगली से नफ़रत क्यों करता है?'],
      ['en', 'Does Mowgli kill Shere Khan?'],
      ['mr', 'अकेला कोण आहे?'],
      ['en', 'How does Shere Khan die?'],
      ['hi', 'क्या मोगली गाँव में रहने लगता है?'],
      ['en', 'Does Mowgli start living in the village?'],
      ['en', 'Why did Mowgli leave the wolves?'],
      ['en', 'Why does Bagheera know about men?'],
    ],
  ],
  [
    'shatranj-ke-khiladi-103',
    [60, 0],
    [
      ['hi', 'मीर साहब कौन हैं?'],
      ['hi', 'बेगम साहिबा नाराज़ क्यों हुईं?'],
      ['en', 'Who is Mirza?'],
      ['hi', 'दोनों शतरंज खेलने बाहर क्यों जाते हैं?'],
      ['hi', 'आख़िर में दोनों का क्या होता है?'],
      ['hi', 'क्या दोनों एक दूसरे को मार देते हैं?'],
    ],
  ],
  [
    'bade-bhai-sahab-3',
    [6, 0],
    [
      ['hi', 'भाई साहब कौन हैं?'],
      ['hi', 'बड़े भाई फ़ेल क्यों हुए?'],
      ['en', 'Who tells this story?'],
      ['hi', 'बड़े भाई किस दरजे में थे?'],
      ['en', 'How much older is his brother?'],
      ['hi', 'क्या बड़े भाई फिर से फ़ेल होते हैं?'],
      ['en', 'Why did the elder brother fail?'],
      ['hi', 'छोटा भाई इतना कम पढ़कर भी पास क्यों हो गया?'],
      ['en', 'Why does the elder brother not fly kites?'],
    ],
  ],
];

const blocksOf = (book: Book, chapter: number, lang: Language): Block[] =>
  book.lang
    ? readBlocks(book.id, chapter)
    : chapterOfPart(read<Part>(`../stories/${book.id}/part-${chapter}.json`), {}, lang === 'hi' ? 'hi' : 'en')
        .blocks;

/** What the chapter is about, as it was found the first time. */
async function vectorsOf(name: string, passages: Passage[]): Promise<Int8Array> {
  const file = join(folder, `${name}.vectors`);
  if (!existsSync(file)) {
    const texts = passages.map((passage) => passage.map(({ text }) => text).join(' '));
    const start = Date.now();
    writeFileSync(file, packed(await patiently(() => embedPassages(ticket(), texts))));
    console.log(name, texts.length, 'passages', Date.now() - start, 'ms');
  }
  return new Int8Array(readFileSync(file));
}

const report: string[] = [];
const short: string[] = [];
const note = (line: string) => {
  report.push(line);
  writeFileSync(join(folder, 'answers.md'), report.join('\n'));
};
const timed = async <T>(what: () => Promise<T>): Promise<[T | undefined, string]> => {
  const start = Date.now();
  try {
    return [await patiently(what), `${Date.now() - start} ms`];
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    return [undefined, `refused, ${error.message}`];
  }
};

for (const [place, at, questions] of PLACES) {
  if (only.length && !only.includes(place)) continue;
  const [, id = '', n = ''] = place.match(/^(.+)-(\d+)$/) ?? [];
  const book = readBook(id);
  if (!book) throw new Error(`There is no ${id}.`);
  const chapter = chapterOf(Number(n));
  note(`\n## ${place}, until ${at}`);
  for (const [lang, typed] of questions) {
    const chapters = await Promise.all(
      Array.from({ length: chapter }, async (_, i) => {
        const all = passagesOf(i + 1, blocksOf(book, i + 1, lang));
        const name = `${id}-${i + 1}${book.lang ? '' : lang === 'hi' ? '-hi' : '-en'}`;
        return { name, all };
      }),
    );
    const all = before(
      chapters.flatMap((each) => each.all),
      chapter,
      at,
    );
    const pages = all
      .flat()
      .map(({ text }) => text)
      .join('\n');
    note(`\n### ${lang}: ${typed}\n`);
    let asked = typed;
    if (hasVoices) {
      const mp3 = await patiently(() =>
        readAloud(ticket(), typed, `${lang}-IN`, { speaker: voiceFor(id, lang) }),
      );
      const [plain, plainMs] = await timed(() => dictate(ticket(), mp3, ''));
      const [heard, ms] = await timed(() => dictate(ticket(), mp3, pages.slice(-20_000)));
      note(`- Dictate alone, ${plainMs}: ${plain?.text} (${plain?.language})`);
      note(`- Dictate with the pages, ${ms}: ${heard?.text} (${heard?.language})`);
      asked = heard?.text || typed;
    }
    const [query, queryMs] = await timed(() => embedQuestion(ticket(), asked));
    const near: number[] = [];
    for (const { name, all } of chapters) near.push(...nearness(await vectorsOf(name, all), query ?? []));
    const places = placesFor(all, query ? near : [], asked);
    const top = near
      .map((score, i) => ({ score, passage: all[i] ?? [] }))
      .filter(({ passage }) => passage.length)
      .toSorted((a, b) => b.score - a.score)
      .slice(0, 3);
    note(
      `- nearest (${queryMs}): ${top.map(({ score, passage }) => `${score.toFixed(2)} “${passage[0]?.text.slice(0, 60)}”`).join(' · ')}`,
    );
    const lines = linesOf(places);
    note(
      `- ${places.length} passages, ${lines.length} lines, ${lines.reduce((sum, { text }) => sum + text.length, 0)} letters`,
    );
    const question = whatTheBookSays(
      book.title.en,
      lines.map(({ text }) => text),
      asked,
      lang,
      tellerOf(
        existsSync(new URL(`../stories/${id}/guests.json`, import.meta.url))
          ? read<Guest[]>(`../stories/${id}/guests.json`)
          : [],
      ),
    );
    const tries: Parameters<typeof choose>[0] = [];
    const says: string[] = [];
    for (const model of MODELS) {
      const [answer, ms] = await timed(() => ask(ticket(), model, question));
      if (!answer) {
        note(`- **${model}**: ${ms}`);
        continue;
      }
      const line = lines[answer.line - 1];
      const state = { lines: lines.map(({ text }) => text).join('\n'), question: asked, answer: answer.says };
      const [so, soMs] = await timed(() => chances(ticket(), state, isItSo));
      const numbers = Object.keys(isItSo)
        .map((name, i) => `${name} ${so?.[i]?.toFixed(2)}`)
        .join(', ');
      says.push(`${answer.says} (${numbers})`);
      note(
        `- **${model}**, ${ms}, ${numbers} (${soMs}): ${answer.says}\n  - ${answer.line}${line ? ` (${line.chapter}, ${line.at}): ${line.text}` : ''}`,
      );
      tries.push({ hasLine: !!line, doubt: line ? doubtAbout(answer.says, so ?? []) : 0 });
    }
    const first = choose(tries.slice(0, 1), false);
    const heard = first === 'next' ? choose(tries, true) : first;
    note(`- **They hear: ${typeof heard === 'number' ? heard + 1 : 'the pages don’t tell'}**`);
    short.push(
      `- ${place} ${typed} → ${typeof heard === 'number' ? `${heard + 1}: ${says[heard]}` : `nothing. ${says.join(' | ')}`}`,
    );
    writeFileSync(join(folder, 'short.md'), short.join('\n'));
    console.log(place, lang, typed);
  }
}
