import { Hono } from 'hono';
import { z } from 'zod';
import type { TalkOn } from '../../shared/api.ts';
import { sectionOf } from '../../shared/book.ts';
import { guestsAt } from '../../shared/guests.ts';
import { isLanguage } from '../../shared/languages.ts';
import { MEET_IN_ALL, MEET_TURNS, PIECE_BYTES, REPLY_LETTERS } from '../../shared/limits.ts';
import type { App } from '../env.ts';
import { json, known, oneLine, refuse, toTheEnd } from '../guard.ts';
import { hearTalk, reply } from '../make/meet.ts';
import { check, recall } from '../make/recall.ts';
import { mp3Seconds } from '../mp3.ts';
import { ASKED } from '../prompts/recall.ts';
import { bookFor, cueOf, guestsOf } from '../stories.ts';

/** Talking with someone from a book, at the end of a section of it. */
export const meet = new Hono<App>();

/** An MP3 comes out a little longer than what was recorded. */
const LONGEST = MEET_IN_ALL + 1;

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
  const names = (await cueOf(env, book.id, n))?.names ?? guestsOf(book.id).map(({ name }) => name.en);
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
  const guest = book && guestsAt(guestsOf(book.id), n).find(({ id }) => id === c.req.param('guest'));
  if (!guest || !sectionOf(book, n)) return refuse(c, 'gone');
  return c.json(await reply(env, me, book, n, guest, c.req.valid('json')));
});
