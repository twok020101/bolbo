/// <reference types="@cloudflare/vitest-plugin/types" />
import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeAll } from 'vitest';
import type { Audience, Family, Me, Review } from '../../shared/api.ts';
import { CONSENT } from '../../shared/consent.ts';
import type { Look, Telling, Thing } from '../../shared/telling.ts';
import { folder, writeJson, writeOnce } from '../../worker/files.ts';

/** Browsers, people and finished tellings for the tests. Every file that imports this gets an empty database. */

declare global {
  namespace Cloudflare {
    interface Env {
      /** Only in tests: see vitest.config.ts. */
      MIGRATIONS: D1Migration[];
    }
  }
}

beforeAll(() => applyD1Migrations(env.DB, env.MIGRATIONS));

export const HOME = 'https://bolbo.test';

type Extra = { json?: unknown; body?: BodyInit; headers?: Record<string, string> };

/** One browser on its own network. It keeps the cookie that the server gives it. */
export class Browser {
  id = '';
  cookie = '';

  constructor(readonly ip = `2001:db8:${crypto.randomUUID().slice(9, 18).replace('-', ':')}::1`) {}

  async send(method: string, path: string, { json, body, headers }: Extra = {}): Promise<Response> {
    const reply = await exports.default.fetch(
      new Request(HOME + path, {
        method,
        body: json === undefined ? body : JSON.stringify(json),
        redirect: 'manual',
        headers: {
          origin: HOME,
          cookie: this.cookie,
          'cf-connecting-ip': this.ip,
          ...(json === undefined ? {} : { 'content-type': 'application/json' }),
          ...headers,
        },
      }),
    );
    const cookie = reply.headers.get('set-cookie');
    if (cookie) this.cookie = cookie.split(';', 1)[0] ?? '';
    return reply;
  }

  /** The status alone, for the many tests that only ask "may they?". */
  async status(method: string, path: string, extra?: Extra): Promise<number> {
    const reply = await this.send(method, path, extra);
    await reply.arrayBuffer();
    return reply.status;
  }

  async read<T>(path: string): Promise<T> {
    return (await this.send('GET', path)).json<T>();
  }
}

/** Someone with the cookie, and a name if one is given. */
export async function person(name?: string): Promise<Browser> {
  const browser = new Browser();
  const me = await (await browser.send('POST', '/api/me', { json: {} })).json<Me>();
  browser.id = me.id;
  if (name) await browser.send('PATCH', '/api/me', { json: { name } });
  return browser;
}

type Told = {
  story?: string;
  part?: number;
  audience?: Audience;
  review?: Review;
  /** The telling that this one answers. */
  answers?: { id: string; teller: Browser };
  at?: number;
  /** False for one whose voice never arrived. */
  finished?: boolean;
  consent?: number;
  /** What was said, instead of one word. */
  said?: Pick<Telling, 'words' | 'lines'>;
  audio?: Partial<Telling['audio']>;
  /** The voice file, where it has to be a real one. */
  mp3?: ArrayBuffer;
  thing?: Thing;
  look?: Look;
};

export const VOICE = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);

/** A telling with its rows and files, as if it had been made and shared. */
export async function told(teller: Browser, options: Told = {}): Promise<string> {
  const { story = 'bade-bhai-sahab', part = 1, audience = 'me', review = 'passed' } = options;
  const { answers, at = Date.now(), finished = true, consent = CONSENT, said, thing, look } = options;
  const { audio, mp3 = VOICE.buffer } = options;
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO tellings (id, person_id, reply_to, space_id, story, part, consent, audience, review, ms, created_at, shared_at)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`,
  )
    .bind(
      id,
      teller.id,
      answers?.id ?? null,
      answers?.teller.id ?? teller.id,
      story,
      part,
      consent,
      audience,
      review,
      finished ? 9000 : null,
      at,
      audience === 'me' ? null : at,
    )
    .run();
  if (!finished) return id;
  const telling: Telling = {
    v: 1,
    id,
    story,
    part,
    lang: 'hi-IN',
    by: 'an old name',
    audio: { url: '', secs: 9, voice: 'own', ...audio },
    words: [{ w: 'शब्द', s: 0, e: 1 }],
    lines: [{ from: 0, to: 0, scene: 'teller' }],
    ...said,
    look,
    thing: thing && { said: thing.said, state: 'drawing' },
  };
  await writeJson(env.MEDIA, id, 'telling', telling);
  await writeOnce(env.MEDIA, id, 'voice.mp3', mp3, 'audio/mpeg');
  if (thing) {
    await writeJson(env.MEDIA, id, 'thing', thing);
    await writeOnce(env.MEDIA, id, 'picture', VOICE.buffer, 'image/webp');
  }
  return id;
}

/** Opens the teller's family link in this browser. */
export async function joinFamily(teller: Browser, relative: Browser): Promise<Family> {
  const link = await teller.send('POST', '/api/family/link', { json: { fresh: false } });
  const { token } = await link.json<{ token: string }>();
  return (await relative.send('POST', '/api/family/open', { json: { token } })).json<Family>();
}

export const filesOf = async (id: string) =>
  (await env.MEDIA.list({ prefix: folder(id) })).objects.map((file) => file.key);

/** Silence, as real MP3 frames: 24 kHz, 64 kbit/s, 24 ms each. */
export const mp3 = (seconds: number) => {
  const frame = new Uint8Array(192);
  frame.set([0xff, 0xf3, 0x84, 0xc4]);
  const count = Math.ceil(seconds / 0.024);
  const file = new Uint8Array(count * frame.length);
  for (let i = 0; i < count; i++) file.set(frame, i * frame.length);
  return file;
};
