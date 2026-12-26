import { type Context, Hono } from 'hono';
import { z } from 'zod';
import type { AdminPage, BookDecision, Decision, PotSize, Spending } from '../../shared/admin.ts';
import { NAME_LETTERS } from '../../shared/limits.ts';
import { booksToJudge, decideBook } from '../db/books.ts';
import { countToday, decide, mayLook, posts } from '../db/owner.ts';
import { becomeAiTeller, moveToPot } from '../db/people.ts';
import { allowSpending, pots, resizePot } from '../db/spending.ts';
import type { App } from '../env.ts';
import { folder, readBookFile, readJson } from '../files.ts';
import { giveCookie, isSecret, json, known, oneLine, refuse } from '../guard.ts';
import { hashed, randomToken } from '../hash.ts';

const Deciding = z.object({ review: z.enum(['approved', 'removed']) }) satisfies z.ZodType<Decision>;
const DecidingBook = z.object({
  state: z.enum(['approved', 'refused']),
}) satisfies z.ZodType<BookDecision>;
const Allowing = z.object({ allowed: z.boolean() }) satisfies z.ZodType<Spending>;
const Amount = z.int().min(0).max(1_000_000);
const Resizing = z.object({ dayCap: Amount, totalCap: Amount }) satisfies z.ZodType<PotSize>;

const AiTeller = z.object({
  name: oneLine(NAME_LETTERS).min(1),
  /** One of Sarvam's. */
  voice: z.string().regex(/^[a-z_]{1,60}$/),
});

const done = (c: Context, ok: boolean) => (ok ? c.body(null, 204) : refuse(c, 'gone'));

export const admin = new Hono<App>();

admin.use(async (c, next) => {
  const allowed = await isSecret(c.env.ADMIN_KEY, c.req.header('x-admin-key') ?? '');
  return allowed ? next() : refuse(c, 'gone');
});

admin.get('/', async (c) => {
  const { DB, MEDIA } = c.env;
  const [rows, uploads, purses, today] = await Promise.all([
    posts(DB),
    booksToJudge(DB),
    pots(DB),
    countToday(DB),
  ]);
  const withWords = rows.map(async (row) => {
    const telling = await readJson(MEDIA, row.id, 'telling');
    return { ...row, words: telling?.words.map(({ w }) => w).join(' ') ?? '' };
  });
  const withStart = uploads.map(async (book) => ({ ...book, start: await startOf(MEDIA, book.id) }));
  const page: AdminPage = {
    posts: await Promise.all(withWords),
    books: await Promise.all(withStart),
    pots: purses,
    today,
  };
  return c.json(page);
});

/** In letters. Enough to see what kind of book it is. */
const START = 600;

async function startOf(media: R2Bucket, book: string): Promise<string> {
  const chapter = await readBookFile(media, book, 'chapter-1');
  const lines = chapter?.blocks.map(({ t }) => t).filter(Boolean) ?? [];
  return lines.join('\n').slice(0, START);
}

admin.put('/books/:id', json(DecidingBook), async (c) =>
  done(c, await decideBook(c.env.DB, c.req.param('id'), c.req.valid('json').state)),
);

admin.put('/tellings/:id', json(Deciding), async (c) =>
  done(c, await decide(c.env.DB, c.req.param('id'), c.req.valid('json').review)),
);

admin.get('/tellings/:id/voice', async (c) => {
  const id = c.req.param('id');
  const voice = (await mayLook(c.env.DB, id)) && (await c.env.MEDIA.get(`${folder(id)}voice.mp3`));
  return voice ? c.body(voice.body, 200, { 'content-type': 'audio/mpeg' }) : refuse(c, 'gone');
});

admin.patch('/pots/:id', json(Resizing), async (c) =>
  done(c, await resizePot(c.env.DB, c.req.param('id'), c.req.valid('json'))),
);

admin.put('/spending', json(Allowing), async (c) => {
  await allowSpending(c.env.DB, c.req.valid('json').allowed);
  return c.body(null, 204);
});

/** Puts the owner's own browser on the testing pot, which has no limit of tellings a day. */
admin.put('/testing', known, async (c) => {
  await moveToPot(c.env.DB, c.var.me.id, 'testing');
  return c.body(null, 204);
});

/** Whoever asks speaks as this AI storyteller from now on. For scripts/ai-tellers.ts, never for a browser someone uses. */
admin.put('/tellers/:ai{[a-z-]{1,40}}', json(AiTeller), async (c) => {
  const token = randomToken(32);
  const { name, voice } = c.req.valid('json');
  await becomeAiTeller(c.env.DB, { ai: c.req.param('ai'), name, voice, tokenHash: await hashed(token) });
  giveCookie(c, token);
  return c.body(null, 204);
});
