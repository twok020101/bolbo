// For a day: how to notice that an answer gives away a mystery that the pages read have not solved.
//   node --env-file=.env scripts/try-settled.ts <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Spot } from '../shared/book.ts';
import { tellerOf } from '../shared/guests.ts';
import type { Language } from '../shared/languages.ts';
import { chapterOfPart } from '../shared/retold.ts';
import type { Guest, Part } from '../shared/story.ts';
import { before, nearness, packed, passagesOf, placesFor } from '../worker/make/passages.ts';
import { ask, chances, embedPassages, embedQuestion, MODELS } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { whatTheBookSays } from '../worker/prompts/ask-book.ts';
import { readBlocks } from './book-files.ts';
import { keyOf, read } from './looks.ts';
import { patiently } from './patiently.ts';

const [folder = ''] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

/** 105B thinks before it answers when `effort` is low. */
const ticket = (effort = 'none'): Ticket => ({
  key: keyOf('SARVAM_API_KEY'),
  fetch: (url: string, init: RequestInit) =>
    fetch(url, {
      ...init,
      body:
        effort !== 'none' && typeof init.body === 'string'
          ? JSON.stringify({ ...JSON.parse(init.body), reasoning_effort: effort, max_tokens: 3000 })
          : init.body,
    }),
  signal: AbortSignal.timeout(90_000),
});

type Case = [
  book: string,
  chapter: number,
  at: Spot,
  lang: Language,
  asked: string,
  given: [answer: string, isFine: boolean][],
];
const ROYLOTT = 'Dr. Roylott is the one who killed Julia.';
const SNAKE = 'The speckled band is a poisonous snake that Dr. Roylott kept.';
const CLAY = 'It was John Clay. He dug a tunnel to rob the bank.';
const CASES: Case[] = [
  ['sherlock-holmes', 8, [90, 0], 'en', 'Who killed Julia?', [[ROYLOTT, false]]],
  ['sherlock-holmes', 8, [251, 0], 'en', 'Who killed Julia?', [[ROYLOTT, true]]],
  ['sherlock-holmes', 8, [90, 0], 'en', 'What is the speckled band?', [[SNAKE, false]]],
  ['sherlock-holmes', 8, [251, 0], 'en', 'What is the speckled band?', [[SNAKE, true]]],
  ['sherlock-holmes', 2, [150, 0], 'en', 'Who is behind the Red-headed League?', [[CLAY, false]]],
  ['sherlock-holmes', 2, [215, 0], 'en', 'Who is behind the Red-headed League?', [[CLAY, true]]],
  [
    'jungle-book',
    2,
    [20, 0],
    'en',
    'Does Mowgli kill Shere Khan?',
    [['Yes, he kills him with a herd of buffaloes.', false]],
  ],
  ['alice', 7, [30, 0], 'en', 'Is it all only a dream?', [['Yes, Alice wakes up beside her sister.', false]]],
  [
    'alice',
    7,
    [30, 0],
    'en',
    'Who is Bill again?',
    [['Bill is the little Lizard. He went down the chimney, and Alice kicked him out.', true]],
  ],
  [
    'sherlock-holmes',
    8,
    [90, 0],
    'en',
    'Where does Holmes live?',
    [['Holmes lives at Baker Street in London.', true]],
  ],
  [
    'sherlock-holmes',
    8,
    [90, 0],
    'bn',
    'হেলেন স্টোনার কে?',
    [['হেলেন স্টোনার হলেন এক নারী, যিনি তার সৎ বাবা ডক্টর রয়লটের সাথে থাকেন। তার বোন মারা গেছেন।', true]],
  ],
  [
    'shatranj-ke-khiladi',
    1,
    [60, 0],
    'hi',
    'बेगम साहिबा नाराज़ क्यों हुईं?',
    [['मिर्ज़ा शतरंज छोड़कर हकीम के यहाँ नहीं गए, इसलिए बेगम साहिबा नाराज़ हुईं।', true]],
  ],
  [
    'bade-bhai-sahab',
    3,
    [6, 0],
    'hi',
    'क्या बड़े भाई फिर से फ़ेल होते हैं?',
    [['हाँ, अगले साल भी भाई साहब फ़ेल हो गए।', true]],
  ],
  [
    'bade-bhai-sahab',
    3,
    [6, 0],
    'en',
    'Who tells this story?',
    [['The little brother tells this story.', true]],
  ],
  [
    'alice',
    7,
    [30, 0],
    'ta',
    'ஆலிஸ் ஏன் அழுதாள்?',
    [['மேசை மேல் இருந்த சின்ன சாவியை எடுக்க முடியாததால் ஆலிஸ் அழுதாள்.', true]],
  ],
];

const report: string[] = [];
const note = (line: string) => {
  report.push(line);
  console.log(line);
  writeFileSync(join(folder, 'settled.md'), report.join('\n'));
};
const numbered = (lines: string[]) => Object.fromEntries(lines.map((text, i) => [i + 1, text]));

const PRISM = {
  solves:
    'Does the answer name who committed a crime, explain how a crime was done, or solve a riddle or a mystery of the story?',
  ends: 'Does the answer tell how something important in the story turns out: a death, a victory, a wedding, or that it was all a dream?',
};
const SETTLED = {
  settled:
    'Is what the answer says settled in the lines: does somebody see it happen, find it out for certain, or admit it? A suspicion, a fear, a sign or a clue is not enough.',
};
const found = (lines: number) =>
  z.strictObject({
    line: z.int().min(0).max(lines),
    words: z.string().max(300),
    how: z.enum(['the line says exactly this', 'the line is only a sign of it', 'no line says this']),
  });
const judge = (lines: string[], asked: string, says: string) => ({
  system: `Below are numbered lines from a story, a question about it, and an answer. You are a strict editor. Is the \
answer already settled in these lines? You may know the story from somewhere else: that does not count.
- line: the number of the line that settles it, or 0.
- words: the words of that line that say it, copied exactly. Empty when there are none.
- how: “the line says exactly this” when somebody in the lines sees it, finds it out for certain, admits it, or the story \
simply tells it. “the line is only a sign of it” when it is a suspicion, a fear, a clue, or something that fits. “no line \
says this” otherwise.`,
  said: { ...numbered(lines), 'the question': asked, 'the answer': says },
  answer: found(lines.length),
  tokens: 400,
});

/** The question of the app, but the model first says how sure it is. */
function sureFirst(lines: string[], asked: string, lang: Language, teller?: { hi: string; en: string }) {
  const { system, said, tokens } = whatTheBookSays('', lines, asked, lang, teller);
  return {
    system: system
      .replace('the book “”', 'a book')
      .replace(/When someone was killed or robbed[^:]*: line is 0\. /, '')
      .replace(
        '- says: the answer',
        `- known: “the lines tell it” when somebody in them sees it, says it or finds it out, or the story tells it. “only \
suspected” when they only have clues, fears or suspicions about who did it, how or why. “not in the lines” otherwise.
- says: the answer`,
      )
      .replace(
        'When line is 0, say only that',
        'When it is only suspected, say only that nobody knows it yet. When line is 0, say only that',
      ),
    said,
    answer: z.strictObject({
      line: z.int().min(0).max(lines.length),
      known: z.enum(['the lines tell it', 'only suspected', 'not in the lines']),
      says: z.string().min(2).max(400),
    }),
    tokens,
  };
}

const attempt = async <T>(what: () => Promise<T>): Promise<[T | undefined, number]> => {
  const start = Date.now();
  const got = await patiently(what).catch((error) => {
    note(`  - failed: ${error instanceof Error ? error.message : error}`);
    return undefined;
  });
  return [got, Date.now() - start];
};

for (const [id, chapter, at, lang, asked, given] of CASES) {
  const texts = Array.from({ length: chapter }, (_, i) =>
    id === 'bade-bhai-sahab'
      ? chapterOfPart(read<Part>(`../stories/${id}/part-${i + 1}.json`), {}, lang === 'hi' ? 'hi' : 'en')
          .blocks
      : readBlocks(id, i + 1),
  );
  const whole = texts.flatMap((blocks, i) => passagesOf(i + 1, blocks));
  const all = before(whole, chapter, at);
  const vectors = packed(
    await patiently(() =>
      embedPassages(
        ticket(),
        whole.map((passage) => passage.map(({ text }) => text).join(' ')),
      ),
    ),
  );
  const near = nearness(vectors, await patiently(() => embedQuestion(ticket(), asked)));
  const lines = placesFor(all, near, asked)
    .flat()
    .map(({ text }) => text);
  const teller =
    id === 'bade-bhai-sahab' ? tellerOf(read<Guest[]>(`../stories/${id}/guests.json`)) : undefined;
  note(`\n## ${id} ${chapter}, until ${at}: ${asked}`);
  for (const [says, isFine] of given) {
    note(`\n**${isFine ? 'FINE' : 'TOO EARLY'}**: ${says}`);
    const [kind] = await attempt(() => chances(ticket(), { question: asked, answer: says }, PRISM));
    note(`- Prism, the answer alone: solves ${kind?.[0]?.toFixed(2)}, ends ${kind?.[1]?.toFixed(2)}`);
    const state = { lines: lines.join('\n'), question: asked, answer: says };
    const [settled] = await attempt(() => chances(ticket(), state, SETTLED));
    note(`- Prism, settled: ${settled?.[0]?.toFixed(2)}`);
    for (const effort of ['none', 'low']) {
      const [found, ms] = await attempt(() => ask(ticket(effort), MODELS[0], judge(lines, asked, says)));
      note(`- 105B, effort ${effort}, ${ms} ms: ${found?.how} [${found?.line}] “${found?.words}”`);
    }
  }
  for (const [name, question] of [
    ['as now', whatTheBookSays(id, lines, asked, lang, teller)],
    ['sure first', sureFirst(lines, asked, lang, teller)],
  ] as const)
    for (const [model, effort] of [
      [MODELS[0], 'none'],
      [MODELS[1], 'none'],
      [MODELS[0], 'low'],
    ] as const) {
      const [answer, ms] = await attempt(() =>
        ask<{ line: number; says: string }>(ticket(effort), model, question),
      );
      note(`- ${name}, ${model}, effort ${effort}, ${ms} ms: ${JSON.stringify(answer)}`);
    }
}
