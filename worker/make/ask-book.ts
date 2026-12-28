import type { AskBook, BookSaid, HeardTalk } from '../../shared/api.ts';
import { type Book, chapterOf, type Section } from '../../shared/book.ts';
import { tellerOf } from '../../shared/guests.ts';
import { isLanguage } from '../../shared/languages.ts';
import { chapterOfPart } from '../../shared/retold.ts';
import type { Bindings, Person } from '../env.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, PRICE, type Price, paid, priceFor, priceOfVectors } from '../paid/index.ts';
import { dictate, embedPassages, embedQuestion, MODELS, type Model } from '../paid/sarvam.ts';
import { fromBase64, toBase64 } from '../paid/ticket.ts';
import { type Answer, choose, doubtAbout, isItSo, whatTheBookSays } from '../prompts/ask-book.ts';
import { spoken } from '../prompts/recall.ts';
import type { Question } from '../prompts.ts';
import { orNull, Refused } from '../refused.ts';
import { cueOf, guestsOf, loadChapter, retoldOf } from '../stories.ts';
import { askInTurn } from './ask.ts';
import { inOwnLetters } from './letters.ts';
import { asksPrism, care, hearTalk, inDanger, talkWork, voiceOf } from './meet.ts';
import { voiceFor } from './narrator.ts';
import {
  before,
  type Line,
  linesOf,
  nearness,
  type Passage,
  packed,
  passagesOf,
  placesFor,
} from './passages.ts';
import { withQuotes } from './quotes.ts';
import { mayBeRetold } from './so-far.ts';

/**
 * A reader asks the book something. It answers only from the pages they have read, and shows where it says so. What they
 * ask is kept nowhere. What each passage is about is found once for everyone, and kept with the book.
 */

/** Raised when the passages are cut in another way. */
const EDITION = 1;
/** Of a very long book, only so many chapters are looked through: the last that were read. */
const CHAPTERS = 40;
/** So many chapters are weighed at a time, the first time that someone asks. */
const AT_ONCE = 4;
/** The end of the chapters until this one, in letters. Only for Dictate, which spells the names as they are there. */
const PAGES = 20_000;

type Read = {
  chapter: number;
  passages: Passage[];
};

/** The chapters until the one they are in, each in passages. */
async function chaptersUntil(env: Bindings, book: Book, here: Section, page?: string): Promise<Read[]> {
  const chapter = chapterOf(here.n);
  const first = Math.max(1, chapter + 1 - CHAPTERS);
  const lang = page === 'hi' ? 'hi' : 'en';
  const all = await Promise.all(
    Array.from({ length: chapter + 1 - first }, async (_, i) => {
      const each = first + i;
      const part = book.lang ? undefined : retoldOf(book.id, each);
      const blocks = part
        ? chapterOfPart(part, {}, lang).blocks
        : (await loadChapter(env, book.id, each))?.blocks;
      return { chapter: each, passages: passagesOf(each, blocks ?? []) };
    }),
  );
  return all.filter(({ passages }) => passages.length > 0);
}

const textOf = (passage: Passage) => passage.map(({ text }) => text).join(' ');

/** What the reader said, as they meant it. */
export async function hearQuestion(
  env: Bindings,
  me: Person,
  book: Book,
  here: Section,
  mp3: ArrayBuffer,
  page?: string,
): Promise<HeardTalk> {
  const chapters = await chaptersUntil(env, book, here, page);
  const pages = chapters
    .flatMap(({ passages }) => passages.map(textOf))
    .join('\n')
    .slice(-PAGES);
  const heard = await paid(talkWork(env, me, book.id), {
    name: `question-${crypto.randomUUID()}:dictate`,
    price: PRICE.dictate,
    saved: async () => null,
    run: (ticket) => dictate(ticket, mp3, pages),
  }).catch(orNull);
  if (!heard) return hearTalk(env, me, book, mp3, (await cueOf(env, book.id, here.n))?.names ?? []);
  const lang = heard.language.split('-')[0] ?? '';
  return { text: heard.text, ...(isLanguage(lang) && { lang }) };
}

/** Null when they can't be found now. Then a passage is found by its words alone. */
async function vectorsOf(work: BookWork, { chapter, passages }: Read): Promise<Int8Array | null> {
  const { MEDIA } = work.env;
  const texts = passages.map(textOf);
  const all = texts.join('\n');
  const name = `vectors-${chapter}-${EDITION}-${await hashed(all)}` as const;
  const found = await paid(work, {
    name,
    price: priceOfVectors(all.length),
    saved: () => readBookFile(MEDIA, work.book, name),
    run: async (ticket) => {
      const { buffer } = packed(await embedPassages(ticket, texts));
      return saveBookFile(MEDIA, work.book, name, toBase64(buffer as ArrayBuffer));
    },
  }).catch(orNull);
  return found === null ? null : new Int8Array(fromBase64(found));
}

/** How near each passage of these chapters is to the question. */
async function nearnessOf(work: BookWork, chapters: Read[], asked: string): Promise<(number | undefined)[]> {
  const query = paid(work, {
    name: `question-${crypto.randomUUID()}:vector`,
    price: priceOfVectors(asked.length),
    saved: async () => null,
    run: (ticket) => embedQuestion(ticket, asked),
  }).catch(orNull);
  const vectors: (Int8Array | null)[] = [];
  for (let from = 0; from < chapters.length; from += AT_ONCE) {
    const some = chapters.slice(from, from + AT_ONCE);
    vectors.push(...(await Promise.all(some.map((chapter) => vectorsOf(work, chapter)))));
  }
  const to = await query;
  return chapters.flatMap(({ passages }, i) => {
    const all = vectors[i];
    return all && to ? nearness(all, to) : passages.map(() => undefined);
  });
}

/** Undefined in a holy text, which is only read. */
export async function askBook(
  env: Bindings,
  me: Person,
  book: Book,
  here: Section,
  { at, lang, page, asked }: AskBook,
): Promise<BookSaid | undefined> {
  const work = talkWork(env, me, book.id);
  const turn = `question-${crypto.randomUUID()}`;
  const chapters = await chaptersUntil(env, book, here, page);
  const [isDanger, isFree, near] = await Promise.all([
    inDanger(work, turn, [{ by: 'me', text: asked }]),
    mayBeRetold(work, book, here),
    nearnessOf(work, chapters, asked),
  ]);
  if (isDanger) return { ...(await care(work, turn, lang)), isCare: true };
  if (!isFree) return;
  const read = before(
    chapters.flatMap(({ passages }) => passages),
    chapterOf(here.n),
    at,
  );
  const lines = linesOf(placesFor(read, near, asked));
  if (!lines.length) return { lang };

  const question = whatTheBookSays(
    book.title.en,
    lines.map(({ text }) => text),
    asked,
    lang,
    tellerOf(guestsOf(book.id)),
  );
  const price = priceFor(question.system.length + JSON.stringify(question.said).length, question.tokens);
  const speaker = voiceFor(book.id, lang);
  let refusal: Refused | undefined;
  const tries: { said?: BookSaid; hasLine: boolean; doubt: number }[] = [];
  for (const [i, model] of MODELS.entries()) {
    const isLast = i === MODELS.length - 1;
    const answer = await answerBy(work, `${turn}:say`, question, price, model).catch((error) => {
      if (!(error instanceof Refused)) throw error;
      refusal = error;
    });
    const line = answer && lines[answer.line - 1];
    if (answer && line) {
      const says = withQuotes(inOwnLetters(lang, spoken(answer.says)));
      const [sound, doubt] = await Promise.all([
        voiceOf(work, `${turn}:${model}`, { voice: { hi: speaker, en: speaker } }, says, lang),
        doubtOf(work, `${turn}:${model}`, lines, asked, says),
      ]);
      const where = {
        chapter: line.chapter,
        at: line.at,
        line: line.text,
        lang: book.lang ?? (page === 'hi' ? 'hi' : 'en'),
      };
      tries.push({ said: { says, lang, ...(sound && { sound }), where }, hasLine: true, doubt });
    } else if (answer) tries.push({ hasLine: false, doubt: 0 });
    const heard = choose(tries, isLast);
    if (heard === 'next') continue;
    const said = heard === 'none' ? undefined : tries[heard]?.said;
    if (said) return said;
  }
  if (refusal && !tries.length) throw refusal;
  return { lang };
}

const answerBy = (work: BookWork, step: string, question: Question<Answer>, price: Price, model: Model) =>
  askInTurn(
    work,
    step,
    question,
    async () => null,
    async (answer) => answer,
    price,
    [model],
  );

/** From 0 to 1. When Prism can't look, they still get their answer. */
async function doubtOf(work: BookWork, turn: string, lines: Line[], asked: string, says: string) {
  const state = { lines: lines.map(({ text }) => text).join('\n'), question: asked, answer: says };
  const found = await asksPrism(work, `${turn}:true`, state, isItSo);
  return doubtAbout(says, found ?? []);
}
