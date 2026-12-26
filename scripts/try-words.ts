// Compares other wordings of the questions for a page in another language and for the meaning of a word, on the real
// Sarvam. Costs about Rs 1 and stops at Rs 2. Run it on the owner's computer only:
//   node --env-file=../.env scripts/try-words.ts <folder>          both
//   node --env-file=../.env scripts/try-words.ts <folder> words    only one of them: pages or words
// Then read <folder>/pages.txt and <folder>/words.txt: under each original stand the answers, one for each wording.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { type Block, sentencesOf } from '../shared/book.ts';
import type { Language } from '../shared/languages.ts';
import { countWords } from '../shared/sentences.ts';
import { ask, askInLines, MODELS } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { type BookLine, howToSayIt, meaningIn, whatItMeans } from '../worker/prompts.ts';
import { readBlocks, readBook, readCue } from './book-files.ts';

const MOST_RUPEES = 2;
/** Far more than one of these questions costs. */
const RUPEES_AT_MOST = 0.12;
const AT_ONCE = 3;
/** Sarvam takes 60 requests a minute from us. In milliseconds. */
const BETWEEN = 1100;
/** Sarvam's price for a million tokens until the end of 2026, in rupees. */
const PRICE = { in: 10, out: 25 };

const [folder = '', only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
const key = process.env.SARVAM_API_KEY;
if (!key) throw new Error('SARVAM_API_KEY is not set.');
mkdirSync(folder, { recursive: true });

/* The wordings */

type Wording = { rules?: string[]; onlyNames?: boolean };

const NO_ENGLISH = (lang: Language) => {
  const [cage, queen] = lang === 'ta' ? ['பறவைக் கூண்டு', 'சிவப்பு ராணி'] : ['चिड़िया का पिंजरा', 'लाल रानी'];
  return `Never leave a word in English letters, not even one in capitals: a bird-cage is ${cage}, and a name that means \
something, such as Red Queen, is ${queen}.`;
};
const ADDRESS: Partial<Record<Language, string>> = {
  hi: 'Friends call each other तुम from the first line to the last. आप is for strangers, elders and clients.',
  ta: 'Friends call each other நீ from the first line to the last. நீங்கள் is for strangers, elders and clients.',
};

const WORDINGS: Record<string, (lang: Language) => Wording> = {
  now: () => ({}),
  names: () => ({ onlyNames: true }),
  letters: (lang) => ({ onlyNames: true, rules: [NO_ENGLISH(lang)] }),
  both: (lang) => ({ onlyNames: true, rules: [NO_ENGLISH(lang), ADDRESS[lang] ?? ''] }),
};

/** It goes in before the lines that say how to answer. */
const withRules = (system: string, rules: string[] = []) =>
  system.replace(
    '\nEach line is one sentence',
    ` ${rules.filter(Boolean).join(' ')}\nEach line is one sentence`,
  );

type Meaning = ReturnType<typeof whatItMeans>;

/** The same question with something said before its last rules. */
const saying =
  (rule: string) =>
  (...asked: Parameters<typeof whatItMeans>): Meaning => {
    const question = whatItMeans(...asked);
    return {
      ...question,
      system: question.system.replace('If the word is a name', `${rule} If the word is a name`),
    };
  };

const FITS = 'Many words have several meanings: say the one that makes sense with the rest of this sentence.';
const OLD =
  'The book can be a hundred years old, so the word may be from old English, or from Urdu or Persian in a Hindi book: say what it meant then.';

/** `thinks` lets the model think first, which costs more and takes longer. */
const MEANINGS: Record<
  string,
  { question: (...asked: Parameters<typeof whatItMeans>) => Meaning; thinks?: boolean }
> = {
  now: { question: whatItMeans },
  fits: { question: saying(FITS) },
  old: { question: saying(`${FITS} ${OLD}`) },
  other: {
    question: (word, sentence, lang) => {
      const question = saying(
        `${FITS} ${OLD} First find another word that could stand in its place in this sentence without changing what it says.`,
      )(word, sentence, lang);
      const answer = z.strictObject({
        another_word_in_its_place: z.string().max(60),
        [meaningIn(lang)]: z.string().max(120),
      }) as unknown as Meaning['answer'];
      return { ...question, answer, tokens: 160 };
    },
  },
  thinks: { question: saying(`${FITS} ${OLD}`), thinks: true },
};

/* What is asked */

/** The start of a piece, as a book, a chapter and a block. */
const PAGES: [book: string, chapter: number, block: number, lang: Language][] = [
  ['alice', 1, 1, 'hi'],
  ['alice', 1, 1, 'ta'],
  ['alice', 7, 2, 'hi'],
  ['alice', 5, 1, 'ta'],
  ['sherlock-holmes', 1, 5, 'hi'],
  ['sherlock-holmes', 2, 3, 'hi'],
  ['sherlock-holmes', 2, 3, 'ta'],
  ['time-machine', 2, 1, 'hi'],
  ['shatranj-ke-khiladi', 1, 3, 'ta'],
];

/** A few words of its sentence, and the word. */
const WORDS: [book: string, chapter: number, piece: string, word: string, lang: Language][] = [
  ['shatranj-ke-khiladi', 1, 'इतनी ताब कहाँ', 'ताब', 'hi'],
  ['shatranj-ke-khiladi', 1, 'इतनी ताब कहाँ', 'ताब', 'en'],
  ['shatranj-ke-khiladi', 1, 'नाश्ता करके बिसात', 'बिसात', 'hi'],
  ['shatranj-ke-khiladi', 1, 'मात हुई जाती थी', 'मात', 'en'],
  ['shatranj-ke-khiladi', 1, 'यहीं आड़ में', 'आड़', 'hi'],
  ['bade-bhai-sahab-original', 1, 'मेरा जी पढ़ने', 'जी', 'en'],
  ['bade-bhai-sahab-original', 1, 'फटकार और घुड़कियाँ', 'घुड़कियाँ', 'hi'],
  ['bade-bhai-sahab-original', 1, 'कनकौए उड़ाने', 'कनकौए', 'hi'],
  ['alice', 1, 'by her sister on the bank', 'bank', 'hi'],
  ['alice', 1, 'fancy curtseying', 'fancy', 'hi'],
  ['alice', 1, 'Antipathies', 'Antipathies', 'hi'],
  ['alice', 3, 'they all looked so grave', 'grave', 'hi'],
  ['alice', 7, 'They lived on treacle', 'treacle', 'ta'],
  ['sherlock-holmes', 1, 'looked twice at such a shabby fare', 'fare', 'hi'],
  ['sherlock-holmes', 1, 'heard upon the stairs and in the passage', 'passage', 'ta'],
  ['sherlock-holmes', 1, 'the singular tragedy', 'singular', 'hi'],
  ['sherlock-holmes', 2, 'a very stout, florid-faced', 'stout', 'hi'],
  ['sherlock-holmes', 5, 'a long draught of water', 'draught', 'hi'],
];

const MOST_WORDS = 350;
const MOST_BLOCKS = 12;

function linesFrom(blocks: Block[], start: number): BookLine[] {
  const lines: BookLine[] = [];
  let words = 0;
  for (const [block, one] of blocks.slice(start, start + MOST_BLOCKS).entries()) {
    const sentences = sentencesOf(one).map((text) => ({ text: text.trim(), block }));
    words += sentences.reduce((sum, { text }) => sum + countWords(text), 0);
    if (words > MOST_WORDS && lines.length > 0) break;
    lines.push(...sentences.filter(({ text }) => /\p{L}/u.test(text)));
  }
  return lines;
}

const asked = WORDS.map(([book, chapter, piece, word, lang]) => {
  const sentences = readBlocks(book, chapter).flatMap(sentencesOf);
  const sentence = sentences.find((text) => text.includes(piece))?.trim();
  if (!sentence) throw new Error(`“${piece}” is not in ${book}, chapter ${chapter}`);
  return { word, sentence, lang };
});

/* Asking */

const Usage = z.object({ usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }) });
let rupees = 0;
let waiting = 0;

let next = 0;
/** Until it may ask again. */
async function turn(): Promise<void> {
  const wait = Math.max(0, next - performance.now());
  next = performance.now() + wait + BETWEEN;
  await new Promise((resolve) => setTimeout(resolve, wait));
}

async function measured(url: string, init: RequestInit): Promise<Response> {
  const reply = await fetch(url, init);
  if (reply.ok) {
    const { usage } = Usage.parse(await reply.clone().json());
    rupees += (usage.prompt_tokens * PRICE.in + usage.completion_tokens * PRICE.out) / 1_000_000;
  }
  return reply;
}

/** Asks once, and never when it could go over the limit. */
async function once<T>(run: (ticket: Ticket) => Promise<T>): Promise<{ answer: T | null; secs: number }> {
  if (rupees + (waiting + 1) * RUPEES_AT_MOST > MOST_RUPEES) return { answer: null, secs: 0 };
  waiting++;
  await turn();
  const start = performance.now();
  try {
    const answer = await run({ key: key ?? '', fetch: measured, signal: AbortSignal.timeout(60_000) });
    return { answer, secs: (performance.now() - start) / 1000 };
  } catch (error) {
    console.log(`  no answer: ${error instanceof Error ? error.message : error}`);
    return { answer: null, secs: (performance.now() - start) / 1000 };
  } finally {
    waiting--;
  }
}

async function eachOf<T, R>(list: T[], run: (one: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  const queue = list.entries();
  const takeTurns = async () => {
    for (const [i, one] of queue) results[i] = await run(one);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, takeTurns));
  return results;
}

const inLatin = (text: string) => text.match(/[A-Za-z][A-Za-z'’-]+/g) ?? [];
const timesIn = (text: string, words: RegExp) => text.match(words)?.length ?? 0;

const pages = await eachOf(
  (only === 'words' ? [] : PAGES).flatMap(([book, chapter, block, lang]) =>
    Object.keys(WORDINGS).map((wording) => ({ book, chapter, block, lang, wording })),
  ),
  async ({ book, chapter, block, lang, wording }) => {
    const { rules, onlyNames } = WORDINGS[wording]?.(lang) ?? {};
    const lines = linesFrom(readBlocks(book, chapter), block);
    const all = readCue(book, 101)?.names ?? [];
    // The names also help to recognise speech, so things such as a rabbit-hole are among them.
    const names = onlyNames ? all.filter((name) => !/^[a-z]/.test(name)) : all;
    const question = howToSayIt(lines, lang, { title: readBook(book)?.title.en ?? '', before: '', names });
    const ruled = { ...question, system: withRules(question.system, rules) };
    const { answer, secs } = await once((ticket) => askInLines(ticket, MODELS[0], ruled));
    return { page: `${book} ${chapter}/${block} ${lang}`, wording, lines, answer, secs };
  },
);

/** As the app asks, but the model may think before it answers. */
const thinking: Ticket['fetch'] = (url, { body, ...init }) => {
  const asked = { ...JSON.parse(String(body)), reasoning_effort: 'low', max_tokens: 1200 };
  return measured(url, { ...init, body: JSON.stringify(asked) });
};

const words = await eachOf(
  (only === 'pages' ? [] : asked).flatMap((one) =>
    Object.entries(MEANINGS).map(([wording, how]) => ({ ...one, ...how, wording })),
  ),
  async ({ word, sentence, lang, wording, question, thinks }) => {
    const { answer, secs } = await once((ticket) =>
      ask(thinks ? { ...ticket, fetch: thinking } : ticket, MODELS[0], question(word, sentence, lang)),
    );
    return { word: `${word} (${lang}): ${sentence}`, wording, answer, secs };
  },
);

/* What came back */

const report: string[] = [];
for (const wording of only === 'words' ? [] : Object.keys(WORDINGS)) {
  const own = pages.filter((page) => page.wording === wording);
  const text = own.flatMap(({ answer }) => answer ?? []).join(' ');
  const missing = own.reduce(
    (sum, { lines, answer }) => sum + (answer?.filter((line) => !line).length ?? lines.length),
    0,
  );
  report.push(
    `${wording}: ${inLatin(text).length} words in English letters (${[...new Set(inLatin(text))].join(', ')}), ` +
      `${missing} lines missing, slowest ${Math.max(...own.map(({ secs }) => secs)).toFixed(1)} s, ` +
      `तुम ${timesIn(text, /तुम/g)}, आप ${timesIn(text, /(?<!\p{L})आप/gu)}, நீங்கள் ${timesIn(text, /நீங்கள்|உங்கள/g)}, நீ ${timesIn(text, /(?<!\p{L})(நீ|உன்)(?!ங)/gu)}`,
  );
}
report.push(`Rs ${rupees.toFixed(2)}`);

const text = (parts: string[]) => `${parts.join('\n')}\n`;
const original = pages.filter(({ wording }) => wording === 'now');
writeFileSync(
  join(folder, 'pages.txt'),
  text(
    original.flatMap(({ page, lines }) => [
      `\n===== ${page}`,
      ...lines.flatMap(({ text }, i) => [
        `\n${text}`,
        ...pages
          .filter((one) => one.page === page)
          .map(({ wording, answer }) => `  ${wording}: ${answer?.[i] ?? '-'}`),
      ]),
    ]),
  ),
);
writeFileSync(
  join(folder, 'words.txt'),
  text(
    [...new Set(words.map(({ word }) => word))].flatMap((word) => [
      `\n${word}`,
      ...words
        .filter((one) => one.word === word)
        .map(({ wording, answer, secs }) => `  ${wording} ${secs.toFixed(1)} s: ${JSON.stringify(answer)}`),
    ]),
  ),
);
writeFileSync(join(folder, 'report.txt'), text(report));
console.log(report.join('\n'));
