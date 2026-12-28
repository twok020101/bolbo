import { type Context, Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { z } from 'zod';
import type { Refusal } from '../../shared/api.ts';
import { CONSENT } from '../../shared/consent.ts';
import type { Cut } from '../../shared/cut.ts';
import { isLanguage } from '../../shared/languages.ts';
import {
  ANSWER_IN_ALL,
  ANSWER_LETTERS,
  ANSWER_PIECE,
  PIECE,
  PIECE_BYTES,
  TAIL,
  TALK_IN_ALL,
  TYPED_LETTERS,
  VOICE_BYTES,
} from '../../shared/limits.ts';
import type { Cue } from '../../shared/story.ts';
import { countTelling } from '../db/spending.ts';
import {
  addTelling,
  dropUnfinishedAnswer,
  finishTelling,
  type NewTelling,
  owned,
  removeTelling,
  visible,
} from '../db/tellings.ts';
import { removeIfGone } from '../delete.ts';
import type { App } from '../env.ts';
import { removeAll, writeOnce } from '../files.ts';
import { json, known, refuse } from '../guard.ts';
import { castFor } from '../make/cast.ts';
import { correctPiece, correctSubtitles, correctTelling } from '../make/correct.ts';
import { lookOf } from '../make/look.ts';
import { matchScenes, wordsOf } from '../make/scenes.ts';
import { textOf } from '../make/sentences.ts';
import { speak } from '../make/speak.ts';
import { makeTelling } from '../make/telling.ts';
import { drawThing } from '../make/thing.ts';
import { hear } from '../make/transcribe.ts';
import { mp3Seconds } from '../mp3.ts';
import type { Work } from '../paid/index.ts';
import { Refused } from '../refused.ts';
import { bookFor, cueOf } from '../stories.ts';

/** From speech to a finished telling: the addresses that a phone calls, in the order it calls them. */
export const make = new Hono<App>();

/** Lets only the person whose voice it is through. Everyone else gets "not found". */
const mine = createMiddleware<App & { Variables: { work: Work & { cue: Cue } } }>(async (c, next) => {
  const { env } = c;
  const [me, id] = [c.var.me?.id ?? '', c.req.param('id') ?? ''];
  const telling = await owned(env.DB, me, id);
  const cue = telling && (await cueOf(env, telling.story, telling.part));
  if (!cue) return refuse(c, 'gone');
  c.set('work', { env, telling, cue });

  const answer = next();
  // This goes on even if the phone loses its connection, so what was paid for is saved.
  c.executionCtx.waitUntil(
    answer.finally(async () => {
      await removeIfGone(env, id);
    }),
  );
  await answer;
});

/* Starting */

const Id = z.uuid();
/** A page that was open when the words changed still sends what its teller agreed to. */
const Consent = z.int().min(1).max(CONSENT);
const Start = z.object({ id: Id, story: z.string(), part: z.int(), consent: Consent });
const StartAnswer = z.object({ id: Id, consent: Consent });

make.post('/tellings', known, json(Start), async (c) => {
  const { id, story, part, consent } = c.req.valid('json');
  const me = c.var.me.id;
  const canTell = (await bookFor(c.env, me, story)) && (await cueOf(c.env, story, part));
  if (!canTell) return refuse(c, 'bad');
  const refusal = await begin(c.env.DB, {
    id,
    person_id: me,
    reply_to: null,
    space_id: me,
    story,
    part,
    consent,
  });
  return refusal ? refuse(c, refusal) : c.body(null, 204);
});

/** A family member answers the same question. The answer is a telling of its own, in the teller's family. */
make.post('/tellings/:id/answers', known, json(StartAnswer), async (c) => {
  const { DB, MEDIA } = c.env;
  const { id, consent } = c.req.valid('json');
  const me = c.var.me.id;
  const telling = await visible(DB, me, c.req.param('id'));
  if (telling?.audience !== 'family' || telling.reply_to) return refuse(c, 'gone');
  if (telling.person_id === me) return refuse(c, 'bad');
  const { space_id, story, part } = telling;
  // The book has been deleted since, and its question with it.
  if (!(await cueOf(c.env, story, part))) return refuse(c, 'gone');

  const leftHalfway = await dropUnfinishedAnswer(DB, me, telling.id, id);
  if (leftHalfway) await removeAll(MEDIA, leftHalfway);
  const refusal = await begin(DB, {
    id,
    person_id: me,
    reply_to: telling.id,
    space_id,
    story,
    part,
    consent,
  });
  return refusal ? refuse(c, refusal) : c.body(null, 204);
});

/** Adds the telling and counts it towards today's five. The same request again changes nothing. */
async function begin(db: D1Database, telling: NewTelling): Promise<Refusal | null> {
  const { id, person_id } = telling;
  if (!(await addTelling(db, telling))) return (await owned(db, person_id, id)) ? null : 'gone';
  if (await countTelling(db, person_id)) return null;
  await removeTelling(db, id);
  return 'day';
}

/* The recording */

/** No recording and no video is longer. In seconds. A phone stops a moment late, hence the last two. */
const LONGEST = TALK_IN_ALL + ANSWER_IN_ALL + TAIL + 2;
const Time = z.number().min(0).max(LONGEST);
const PieceAddress = z.object({
  n: z.coerce.number().pipe(z.int().min(0).max(ANSWER_PIECE)),
  at: z.coerce.number().pipe(Time),
});

make.put('/tellings/:id/pieces/:n', mine, async (c) => {
  const { work } = c.var;
  const address = PieceAddress.safeParse({ n: c.req.param('n'), at: c.req.query('at') });
  if (!address.success) return refuse(c, 'bad');
  const { n, at } = address.data;
  if (work.telling.reply_to && n !== ANSWER_PIECE) return refuse(c, 'bad');
  // An MP3 is a little longer than the sound in it.
  const { mp3, secs } = await readMp3(c, PIECE_BYTES, PIECE + 1);
  return c.json(await hear(work, { n, at, secs, mp3 }));
});

/** `mine` comes first: it finds the telling. */
const byAi = createMiddleware<App>(async (c, next) => (c.var.me?.ai ? next() : refuse(c, 'gone')));

const Words = z.object({
  words: z
    .array(z.object({ w: z.string().trim().min(1).max(80), s: Time, e: Time }))
    .min(1)
    .max(1000),
});

make.put('/tellings/:id/pieces/:n/words', mine, byAi, json(Words), async (c) => {
  const n = PieceAddress.shape.n.safeParse(c.req.param('n'));
  if (!n.success) return refuse(c, 'bad');
  await correctPiece(c.env, c.req.param('id'), n.data, c.req.valid('json').words);
  return c.body(null, 204);
});

make.put('/tellings/:id/words', mine, byAi, json(Words), async (c) => {
  await correctTelling(c.env, c.var.work.telling, c.req.valid('json').words);
  return c.body(null, 204);
});

const Lang = z.string().refine(isLanguage);
const Text = z.string().trim().min(1).max(500);
const Changes = z.object({
  changes: z
    .array(z.object({ now: Text, better: Text }))
    .min(1)
    .max(50),
});

make.put('/tellings/:id/subtitles/:lang', mine, byAi, json(Changes), async (c) => {
  const lang = Lang.safeParse(c.req.param('lang'));
  if (!lang.success) return refuse(c, 'bad');
  await correctSubtitles(c.env, c.var.work.telling, lang.data, c.req.valid('json').changes);
  return c.body(null, 204);
});

make.put('/tellings/:id/voice', mine, async (c) => {
  const { env, telling } = c.var.work;
  const { mp3, secs } = await readMp3(c, VOICE_BYTES, LONGEST);
  await writeOnce(env.MEDIA, telling.id, 'voice.mp3', mp3, 'audio/mpeg');
  await finishTelling(env.DB, telling.id, Math.round(secs * 1000));
  return c.body(null, 204);
});

async function readMp3(c: Context, bytes: number, longest: number) {
  const mp3 = await c.req.arrayBuffer();
  const secs = mp3.byteLength <= bytes ? mp3Seconds(new Uint8Array(mp3)) : null;
  if (secs === null || secs > longest) throw new Refused('bad');
  return { mp3, secs };
}

const Typed = z.object({ text: z.string().trim().min(1).max(TYPED_LETTERS) });

make.post('/tellings/:id/speak', mine, json(Typed), async (c) => {
  const mp3 = await speak(c.var.work, c.req.valid('json').text);
  return c.body(mp3, 200, { 'content-type': 'audio/mpeg' });
});

/* The video */

const Pieces = z.int().min(0).max(ANSWER_PIECE);
const inOrder = (cuts: Cut[]) => cuts.every(([from, to], i) => from <= to && from >= (cuts[i - 1]?.[1] ?? 0));
const Recording = z
  .object({
    pieces: Pieces,
    cuts: z
      .array(z.tuple([Time, Time]))
      .max(500)
      .refine(inOrder),
    secs: Time.positive(),
    loud: z
      .string()
      .regex(/^\d*$/)
      .max(LONGEST * 10),
    answerAt: Time.optional(),
    answerText: z.string().trim().max(ANSWER_LETTERS).optional(),
    text: Typed.shape.text.optional(),
  })
  .refine(({ secs, answerAt = 0 }) => answerAt < secs)
  .refine(({ answerAt, answerText }) => !answerText || answerAt !== undefined);

const Told = json(z.object({ pieces: Pieces }));

/** Called during the question, so that `make` finds the answers ready. */
make.post('/tellings/:id/scenes', mine, Told, async (c) => {
  const { work } = c.var;
  const heard = await wordsOf(work, c.req.valid('json').pieces);
  await Promise.all([matchScenes(work, heard), lookOf(work, textOf(heard))]);
  return c.body(null, 204);
});

/** Also called during the question: drawing the characters takes longest. */
make.post('/tellings/:id/cast', mine, Told, async (c) => {
  const { work } = c.var;
  if (work.telling.reply_to) return refuse(c, 'bad');
  return c.json(await castFor(work, textOf(await wordsOf(work, c.req.valid('json').pieces))));
});

make.post('/tellings/:id/make', mine, json(Recording), async (c) => {
  const { work, me } = c.var;
  const made = c.req.valid('json');
  const isAnswer = work.telling.reply_to !== null;
  const hasTelling = made.pieces > 0 || made.text !== undefined;
  if (isAnswer ? hasTelling || made.answerAt === undefined : !hasTelling) return refuse(c, 'bad');
  return c.json(await makeTelling(work, me ?? { name: '', ai: null }, made));
});

make.post('/tellings/:id/draw', mine, async (c) => c.json(await drawThing(c.var.work)));
