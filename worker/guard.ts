import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { matchedRoutes } from 'hono/route';
import { validator } from 'hono/validator';
import { z } from 'zod';
import type { Refusal } from '../shared/api.ts';
import { PHOTO_BYTES, PIECE_BYTES, VOICE_BYTES } from '../shared/limits.ts';
import { CHAPTER_BYTES, LIST_BYTES } from '../shared/upload.ts';
import { addPerson, personByToken } from './db/people.ts';
import type { Pot } from './db/spending.ts';
import type { App, Person } from './env.ts';
import { hashed, randomToken, sha256 } from './hash.ts';
import { Refused } from './refused.ts';

/** What every request passes before a route sees it: who is asking, from where, how much and how often. */

const STATUS = {
  bad: 400,
  gone: 404,
  day: 429,
  full: 429,
  books: 429,
  busy: 429,
  resting: 503,
  failed: 502,
} as const;

export const refuse = (c: Context, why: Refusal) => c.json({ error: why }, STATUS[why]);

/** Turns whatever a route throws into a refusal. */
export function explain(error: Error, c: Context) {
  if (error instanceof Refused) return refuse(c, error.why);
  if (error instanceof HTTPException) return refuse(c, 'bad');
  // Only where it happened: the message may quote what someone said.
  const where = error.stack?.split('\n    at ').slice(1, 4);
  console.error(JSON.stringify({ step: 'error', kind: error.name, where }));
  return refuse(c, 'failed');
}

/* Headers and logs */

/** public/_headers holds the same ones for the static files. A test keeps the two equal. */
export const SECURITY = {
  'content-security-policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'permissions-policy': 'microphone=(self), camera=(), geolocation=()',
};

export const secured = createMiddleware(async (c, next) => {
  await next();
  if (c.res.webSocket) return; // a line that stays open has no page
  for (const [name, value] of Object.entries(SECURITY)) c.header(name, value);
  if (!c.res.headers.has('cache-control')) c.header('cache-control', 'no-store');
});

/** Logs the route's pattern, because the real address has an id in it. The routes for pages match every address. */
export const logged = createMiddleware(async (c, next) => {
  const start = Date.now();
  await next();
  const route = matchedRoutes(c).findLast(({ path }) => path.startsWith('/api/'));
  const step = `${c.req.method} ${route?.path}`;
  console.log(JSON.stringify({ step, ms: Date.now() - start, status: c.res.status }));
});

/** For a write that must not stop halfway: it goes on even if the phone loses its connection. */
export const toTheEnd = createMiddleware(async (c, next) => {
  const work = next();
  c.executionCtx.waitUntil(work);
  await work;
});

/* Requests that are refused before they are read */

/** Browsers send Origin with every write. If one leaves it out, Sec-Fetch-Site has to vouch for it. */
export const fromOurPages = createMiddleware(async (c, next) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD') return next();
  return fromHere(c, next);
});

/** Also for a line that stays open, which begins with GET: other sites could open one. */
export const fromHere = createMiddleware(async (c, next) => {
  const origin = c.req.header('origin');
  const ours = origin
    ? origin === new URL(c.req.url).origin
    : c.req.header('sec-fetch-site') === 'same-origin';
  return ours ? next() : refuse(c, 'gone');
});

const atMost = (maxSize: number) => bodyLimit({ maxSize, onError: (c) => refuse(c, 'bad') });
const sizedVoice = atMost(VOICE_BYTES);
const sizedPiece = atMost(PIECE_BYTES);
const sizedPhoto = atMost(PHOTO_BYTES);
const sizedChapter = atMost(CHAPTER_BYTES);
const sizedList = atMost(LIST_BYTES);
const sizedJson = atMost(64_000);

export const sized = createMiddleware(async (c, next) => {
  const { path } = c.req;
  if (path.endsWith('/voice')) return sizedVoice(c, next);
  if (path.includes('/pieces/') || path.endsWith('/hear')) return sizedPiece(c, next);
  if (path.startsWith('/api/paper/')) return sizedPhoto(c, next);
  if (path.includes('/chapters/')) return sizedChapter(c, next);
  return path === '/api/books' ? sizedList(c, next) : sizedJson(c, next);
});

/** Reads the body as JSON of this shape. Anything else is refused. */
export const json = <T extends z.ZodType>(shape: T) =>
  validator('json', (value, c) => {
    const read = shape.safeParse(value);
    return read.success ? read.data : refuse(c, 'bad');
  });

/** One line that others will see: no control characters, or the invisible ones that turn the text around them backwards. */
export const oneLine = (letters: number) =>
  z
    .string()
    .trim()
    .normalize('NFC')
    .max(letters)
    .regex(/^[^\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]*$/u);

/* How often */

type Limit =
  | 'NEW_PEOPLE'
  | 'UPLOADS'
  | 'TAPS'
  | 'TRANSLATIONS'
  | 'NEW_BOOKS'
  | 'CHAPTERS'
  | 'WATCHED'
  | 'TALKS'
  | 'LISTENING';

/** An IPv6 home has billions of addresses, so it is counted by the first half, which is the home. */
function network(c: Context): string {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  return ip.includes(':') ? ip.split(':', 4).join(':') : ip;
}

/** False when this network has done this too often in the last minute. */
export const within = async (c: Context<App>, limit: Limit) =>
  (await c.env[limit].limit({ key: network(c) })).success;

export const limited = (limit: Limit) =>
  createMiddleware<App>(async (c, next) => ((await within(c, limit)) ? next() : refuse(c, 'busy')));

/* Who */

/** Takes the same time however much of it is right. Never true when the secret isn't set. */
export async function isSecret(secret: string | undefined, given: string): Promise<boolean> {
  if (!secret) return false;
  return crypto.subtle.timingSafeEqual(await sha256(secret), await sha256(given));
}

/** Safari keeps `__Host-` cookies only over HTTPS. Cloudflare never sends us a request for "localhost". */
const isLocal = (c: Context) => new URL(c.req.url).hostname === 'localhost';
const cookieName = (c: Context) => (isLocal(c) ? 'bolbo' : '__Host-bolbo');

/** The cookie is never renewed, so after this time nobody can be that person again. In milliseconds. */
export const COOKIE_LIFE = 30 * 24 * 3600_000;

/** Makes a new person and gives this browser the cookie. Only its hash is kept. */
export async function join(c: Context<App>, pot: Pot): Promise<Person> {
  const token = randomToken(32);
  const person = await addPerson(c.env.DB, await hashed(token), pot);
  giveCookie(c, token);
  return person;
}

export function giveCookie(c: Context, token: string) {
  setCookie(c, cookieName(c), token, {
    path: '/',
    httpOnly: true,
    secure: !isLocal(c),
    sameSite: 'Lax',
    maxAge: COOKIE_LIFE / 1000,
  });
}

export const who = createMiddleware<App>(async (c, next) => {
  const token = getCookie(c, cookieName(c));
  c.set('me', token ? await personByToken(c.env.DB, await hashed(token)) : null);
  await next();
});

/** For routes that need the cookie. After it, `c.var.me` is never null. */
export const known = createMiddleware<{ Variables: { me: Person } }>(async (c, next) =>
  c.var.me ? next() : refuse(c, 'gone'),
);

/** '' for someone without the cookie, which is what the queries in db.ts expect. */
export const myId = (c: Context<App>) => c.var.me?.id ?? '';
