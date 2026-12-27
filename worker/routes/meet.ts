import { Hono } from 'hono';
import { z } from 'zod';
import type { TalkOn } from '../../shared/api.ts';
import { sectionOf } from '../../shared/book.ts';
import { isLanguage } from '../../shared/languages.ts';
import { MEET_IN_ALL, MEET_TURNS, PIECE_BYTES, REPLY_LETTERS } from '../../shared/limits.ts';
import { isUpload } from '../../shared/upload.ts';
import { ownsBook } from '../db/books.ts';
import type { App } from '../env.ts';
import { removeBookFiles } from '../files.ts';
import { json, known, oneLine, refuse, toTheEnd } from '../guard.ts';
import { guestsFor, whoIsThere } from '../make/guests.ts';
import { hearTalk, reply, talkWork } from '../make/meet.ts';
import { check, recall } from '../make/recall.ts';
import { mp3Seconds } from '../mp3.ts';
import { ASKED } from '../prompts/recall.ts';
import { bookFor, cueOf } from '../stories.ts';

/** Talking with someone from a book, at the end of a section of it. */
export const meet = new Hono<App>();

/** An MP3 comes out a little longer than what was recorded. */
const LONGEST = MEET_IN_ALL + 1;

/** Who is there. In a book that someone brought, they are found the first time. */
meet.post('/:id/:n', toTheEnd, known, async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const id = c.req.param('id');
  const book = await bookFor(env, me.id, id);
  const met = book && (await whoIsThere(talkWork(env, me, id), book, Number(c.req.param('n'))));
  // They may have deleted the book in the meantime.
  if (isUpload(id) && !(await ownsBook(env.DB, me.id, id))) await removeBookFiles(env.MEDIA, id);
  return met ? c.json(met) : refuse(c, 'gone');
});

/** What a reader says, one turn at a time. */
meet.put('/:id/:n/hear', toTheEnd, known, async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const book = await bookFor(env, me.id, c.req.param('id'));
  const n = Number(c.req.param('n'));
  if (!book || !sectionOf(book, n)) return refuse(c, 'gone');
  const mp3 = await c.req.arrayBuffer();
  const secs = mp3.byteLength <= PIECE_BYTES ? mp3Seconds(new Uint8Array(mp3)) : null;
  if (!secs || secs > LONGEST) return refuse(c, 'bad');
  const guests = await guestsFor(talkWork(env, me, book.id), book, n);
  const names = (await cueOf(env, book.id, n))?.names ?? guests.map(({ name }) => name.en);
  return c.json(await hearTalk(env, me, book, mp3, names));
});

const Asked = z.object({
  lang: z.string().refine(isLanguage),
  page: z.string().max(3).optional(),
  talk: z
    .array(z.object({ by: z.enum(['me', 'them']), text: oneLine(REPLY_LETTERS).min(1) }))
    .max(MEET_TURNS * 2)
    // The reader spoke last, or nobody has yet.
    .refine((talk) => !talk.length || talk.at(-1)?.by === 'me'),
}) satisfies z.ZodType<TalkOn>;

const Which = z.coerce.number().int().min(1).max(ASKED);

/** The first or the second question about a section that was read some days ago. */
meet.post('/:id/:n/recall/:lang/:i', toTheEnd, known, async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const { lang, i } = c.req.param();
  const which = Which.safeParse(i);
  const book = await bookFor(env, me.id, c.req.param('id'));
  if (!book || !isLanguage(lang) || !which.success) return refuse(c, 'gone');
  const asked = await recall(env, me, book, Number(c.req.param('n')), lang, which.data);
  return asked ? c.json(asked) : refuse(c, 'gone');
});

const Said = z.object({ said: oneLine(REPLY_LETTERS).min(1) });

/** What the reader said to that. */
meet.post('/:id/:n/recall/:lang/:i/check', toTheEnd, known, json(Said), async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const { lang, i } = c.req.param();
  const which = Which.safeParse(i);
  const book = await bookFor(env, me.id, c.req.param('id'));
  if (!book || !isLanguage(lang) || !which.success) return refuse(c, 'gone');
  const { said } = c.req.valid('json');
  const checked = await check(env, me, book, Number(c.req.param('n')), lang, which.data, said);
  return checked ? c.json(checked) : refuse(c, 'gone');
});

/** What they answer, or how they greet. */
meet.post('/:id/:n/:guest', toTheEnd, known, json(Asked), async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const book = await bookFor(env, me.id, c.req.param('id'));
  const n = Number(c.req.param('n'));
  if (!book || !sectionOf(book, n)) return refuse(c, 'gone');
  const guests = await guestsFor(talkWork(env, me, book.id), book, n);
  const guest = guests.find(({ id }) => id === c.req.param('guest'));
  if (!guest) return refuse(c, 'gone');
  return c.json(await reply(env, me, book, n, guest, c.req.valid('json')));
});
