import { Hono } from 'hono';
import { z } from 'zod';
import type { AskAloud, AskBook, AskSoFar, AskWord, WordMeaning } from '../../shared/api.ts';
import { sectionOf } from '../../shared/book.ts';
import { isLanguage } from '../../shared/languages.ts';
import { REPLY_LETTERS } from '../../shared/limits.ts';
import type { App, Bindings, Person } from '../env.ts';
import { fromHere, json, known, oneLine, refuse, toTheEnd } from '../guard.ts';
import { sayBreath, sayWord } from '../make/aloud.ts';
import { askBook, hearQuestion } from '../make/ask-book.ts';
import { follow, openLine } from '../make/follow.ts';
import { meaningOf } from '../make/meaning.ts';
import { talkWork } from '../make/meet.ts';
import { retoldText, type SectionText, sectionText } from '../make/section.ts';
import { soFar } from '../make/so-far.ts';
import { translateSection } from '../make/translate.ts';
import { isTurn } from '../mp3.ts';
import { workOn } from '../paid/index.ts';
import { Refused } from '../refused.ts';
import { bookFor } from '../stories.ts';

/** What a reader can ask about a book. The phone sends numbers, never text to be translated or read aloud. */
export const books = new Hono<App>();

const Place = z.int().min(0);
const Lang = z.string().refine(isLanguage);
const Asked = z.object({
  block: Place,
  sentence: Place,
  word: z.string().trim().max(60).regex(/^\S+$/),
  lang: Lang,
  page: z.string().max(3).optional(),
}) satisfies z.ZodType<AskWord>;
const Aloud = z.object({
  block: Place,
  sentence: Place,
  letter: Place.default(0),
  lang: Lang,
  isWord: z.literal(true).optional(),
}) satisfies z.ZodType<AskAloud>;

const Stopped = z.object({ at: z.tuple([Place, Place]), lang: Lang }) satisfies z.ZodType<AskSoFar>;

/** A section as it stands on a page in `lang`, or in the book's own language. */
async function onPage(
  env: Bindings,
  me: Person,
  { id, n }: { id: string; n: string },
  lang: string | undefined,
): Promise<SectionText | undefined> {
  const where = [env, me.id, id, Number(n)] as const;
  const retold = lang === 'hi' || lang === 'en' ? await retoldText(...where, lang) : undefined;
  if (retold) return retold;
  const section = await sectionText(...where);
  if (!section || lang === undefined || lang === section.book.lang || !isLanguage(lang)) return section;
  // They have that page, so it is saved, and costs nothing now. Only what failed then is tried again.
  return { ...section, ...(await translateSection(workOn(env, me, section.book.id), section, lang)) };
}

books.post('/:id/sections/:n/word', toTheEnd, known, json(Asked), async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const asked = c.req.valid('json');
  const shown = await onPage(env, me, c.req.param(), asked.page);
  if (!shown) return refuse(c, 'gone');
  const answer: WordMeaning = { meaning: await meaningOf(workOn(env, me, shown.book.id), shown, asked) };
  return c.json(answer);
});

books.post('/:id/sections/:n/aloud', toTheEnd, known, json(Aloud), async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const { lang, block, sentence, letter, isWord } = c.req.valid('json');
  const shown = await onPage(env, me, c.req.param(), lang);
  const work = shown && workOn(env, me, shown.book.id, 'reading');
  const mp3 = work && (await (isWord ? sayWord : sayBreath)(work, shown, lang, [block, sentence, letter]));
  return mp3 ? c.body(mp3, 200, { 'content-type': 'audio/mpeg' }) : refuse(c, 'gone');
});

/** A line for someone who reads a page aloud: their voice goes in, and what Saaras hears comes back at once. */
books.get('/:id/sections/:n/follow/:lang', fromHere, async (c) => {
  if (c.req.header('upgrade') !== 'websocket') return refuse(c, 'bad');
  const {
    env,
    var: { me },
  } = c;
  const { id, n, lang } = c.req.param();
  const { reply, over } = openLine(async (phone) => {
    const book = me && (await bookFor(env, me.id, id));
    if (!book || !sectionOf(book, Number(n)) || !isLanguage(lang)) throw new Refused('gone');
    await follow(talkWork(env, me, book.id), lang, phone);
  });
  c.executionCtx.waitUntil(over);
  return reply;
});

/** What happened until the page they are on. */
books.post('/:id/sections/:n/so-far', toTheEnd, known, json(Stopped), async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const { at, lang } = c.req.valid('json');
  const book = await bookFor(env, me.id, c.req.param('id'));
  const told = book && (await soFar(env, me, book, Number(c.req.param('n')), at, lang));
  return told ? c.json(told) : refuse(c, 'gone');
});

/** What someone says when they ask the book something. */
books.put('/:id/sections/:n/hear', toTheEnd, known, async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const book = await bookFor(env, me.id, c.req.param('id'));
  const here = book && sectionOf(book, Number(c.req.param('n')));
  if (!here) return refuse(c, 'gone');
  const mp3 = await c.req.arrayBuffer();
  if (!isTurn(mp3)) return refuse(c, 'bad');
  return c.json(await hearQuestion(env, me, book, here, mp3, c.req.query('page')));
});

const Question = z.object({
  at: z.tuple([Place, Place]),
  lang: Lang,
  page: z.string().max(3).optional(),
  asked: oneLine(REPLY_LETTERS).min(1),
}) satisfies z.ZodType<AskBook>;

/** Answered only from the pages they have read. */
books.post('/:id/sections/:n/ask', toTheEnd, known, json(Question), async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const book = await bookFor(env, me.id, c.req.param('id'));
  const here = book && sectionOf(book, Number(c.req.param('n')));
  const said = here && (await askBook(env, me, book, here, c.req.valid('json')));
  return said ? c.json(said) : refuse(c, 'gone');
});

books.post('/:id/sections/:n/:lang', toTheEnd, known, async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const lang = c.req.param('lang');
  const section = await sectionText(env, me.id, c.req.param('id'), Number(c.req.param('n')));
  if (!section || !isLanguage(lang) || lang === section.book.lang) return refuse(c, 'gone');
  return c.json(await translateSection(workOn(env, me, section.book.id), section, lang));
});
