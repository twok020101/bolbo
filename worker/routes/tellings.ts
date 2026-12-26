import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { z } from 'zod';
import type { FamilyVideo, Watched } from '../../shared/api.ts';
import { LIKENESS } from '../../shared/consent.ts';
import { isLanguage } from '../../shared/languages.ts';
import type { TellingRow } from '../db/common.ts';
import { filmRows, isFamily } from '../db/family.ts';
import { hearts, report, takeHeartBack, tap, watch } from '../db/taps.ts';
import { deletable, owned, share, visible } from '../db/tellings.ts';
import { removeTellings } from '../delete.ts';
import type { App, Bindings, Person } from '../env.ts';
import { json, known, myId, refuse, toTheEnd } from '../guard.ts';
import { makeVoice, setLikeness } from '../make/likeness.ts';
import { isSafe } from '../make/safety.ts';
import { makeCommonSubtitles, makeSubtitles, savedSubtitles } from '../make/subtitles.ts';
import { bookOf, film, views } from '../views.ts';

/** What people do with a telling once it is made. Making one is in make.ts. */
export const tellings = new Hono<App>();

tellings.get('/:id', async (c) => {
  const [view] = await views(c.env, myId(c), [c.req.param('id')]);
  return view ? c.json(view) : refuse(c, 'gone');
});

const Share = z.object({ audience: z.enum(['family', 'everyone']) });

/** An answer goes only to the family that asked. Someone who has been shut out can no longer send theirs. */
const mayShare = async (db: D1Database, { person_id, reply_to, space_id }: TellingRow) =>
  !reply_to || (await isFamily(db, person_id, space_id));

tellings.patch('/:id', toTheEnd, known, json(Share), async (c) => {
  const { me } = c.var;
  const { audience } = c.req.valid('json');
  const telling = await owned(c.env.DB, me.id, c.req.param('id'));
  if (!telling || !(await mayShare(c.env.DB, telling))) return refuse(c, 'gone');
  const opensFamily = audience === 'everyone' && (telling.reply_to || telling.audience === 'family');
  if (!me.name || !telling.ms || opensFamily) return refuse(c, 'bad');
  // They were told so before they told it, and their screen doesn't offer it.
  const isForFamily = audience === 'everyone' && (await bookOf(c.env.MEDIA, telling))?.book.onlyFamily;
  if (isForFamily) return refuse(c, 'bad');
  // Only what strangers will see is checked. What a family sees can never become public.
  const passed = audience === 'family' || (await isSafe(c.env, telling));
  await share(c.env.DB, me.id, telling.id, audience, passed ? 'passed' : 'held');
  if (audience === 'everyone' && passed) c.executionCtx.waitUntil(makeCommonSubtitles(c.env, telling));
  const [view] = await views(c.env, me.id, [telling.id]);
  return view ? c.json(view) : refuse(c, 'gone');
});

/** What it says in another language, if someone has asked for it before. */
tellings.get('/:id/subtitles/:lang', async (c) => {
  const { id, lang } = c.req.param();
  const telling = isLanguage(lang) && (await visible(c.env.DB, myId(c), id));
  const saved = telling && (await savedSubtitles(c.env, id, lang));
  return saved ? c.json(saved) : refuse(c, 'gone');
});

/** Made now if it has to be: once for everyone, so it doesn't matter who asks. */
tellings.post('/:id/subtitles/:lang', toTheEnd, async (c) => {
  const { id, lang } = c.req.param();
  const telling = isLanguage(lang) && (await visible(c.env.DB, myId(c), id));
  return telling ? c.json(await makeSubtitles(c.env, telling, lang)) : refuse(c, 'gone');
});

const Allowed = z.object({ version: z.union([z.literal(0), z.literal(LIKENESS)]) });

/** Lets it speak other languages in a voice like theirs, or takes that back. */
tellings.put('/:id/likeness', toTheEnd, known, json(Allowed), async (c) => {
  const telling = await owned(c.env.DB, c.var.me.id, c.req.param('id'));
  if (!telling) return refuse(c, 'gone');
  const isSet = await setLikeness(c.env, telling, c.req.valid('json').version === LIKENESS);
  return isSet ? c.body(null, 204) : refuse(c, 'bad');
});

/** Makes that voice now if it has to be. It is at /api/media/:id/voice-<lang>. */
tellings.post('/:id/voices/:lang', toTheEnd, async (c) => {
  const { id, lang } = c.req.param();
  const telling = isLanguage(lang) && (await visible(c.env.DB, myId(c), id));
  if (!telling) return refuse(c, 'gone');
  await makeVoice(c.env, telling, lang);
  return c.body(null, 204);
});

tellings.delete('/:id', toTheEnd, known, async (c) => {
  const ids = await deletable(c.env.DB, c.var.me.id, c.req.param('id'));
  if (!ids.length) return refuse(c, 'gone');
  await removeTellings(c.env, ids);
  return c.body(null, 204);
});

/** Something they may see and didn't tell: nobody can like or report themselves. */
const anothers = createMiddleware<{ Bindings: Bindings; Variables: { me: Person } }, '/:id/*'>(
  async (c, next) => {
    const telling = await visible(c.env.DB, c.var.me.id, c.req.param('id'));
    return telling && telling.person_id !== c.var.me.id ? next() : refuse(c, 'gone');
  },
);

tellings.put('/:id/heart', known, anothers, async (c) => {
  await tap(c.env.DB, c.var.me.id, c.req.param('id'), 'heart');
  return c.json({ hearts: await hearts(c.env.DB, c.req.param('id')) });
});

tellings.delete('/:id/heart', known, anothers, async (c) => {
  await takeHeartBack(c.env.DB, c.var.me.id, c.req.param('id'));
  return c.json({});
});

tellings.put('/:id/ask', known, anothers, async (c) => {
  await tap(c.env.DB, c.var.me.id, c.req.param('id'), 'ask');
  return c.body(null, 204);
});

const Seen = z.object({ heard: z.int().min(0), followed: z.boolean() }) satisfies z.ZodType<Watched>;

/** Someone without a cookie left too soon to get one. Then nobody counts it. */
tellings.put('/:id/watched', json(Seen), async (c) => {
  if (c.var.me) await watch(c.env.DB, c.var.me.id, c.req.param('id'), c.req.valid('json'));
  return c.body(null, 204);
});

tellings.put('/:id/report', known, anothers, async (c) => {
  const counted = await report(c.env.DB, c.var.me.id, c.req.param('id'));
  return counted ? c.body(null, 204) : refuse(c, 'busy');
});

tellings.get('/:id/answers', async (c) => {
  const telling = await visible(c.env.DB, myId(c), c.req.param('id'));
  if (!telling) return refuse(c, 'gone');
  const rows = await filmRows(c.env.DB, myId(c), telling.id);
  const [copy, ...films] = await Promise.all([
    bookOf(c.env.MEDIA, telling),
    ...rows.map(({ id, name }) => film(c.env.MEDIA, id, name)),
  ]);
  const video: FamilyVideo = { film: films.filter((made) => made !== null), book: copy?.book };
  return c.json(video);
});
