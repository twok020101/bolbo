/// <reference types="@cloudflare/vitest-plugin/types" />
import {
  applyD1Migrations,
  createExecutionContext,
  type D1Migration,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { beforeAll } from 'vitest';
import { CONSENT } from '../../shared/consent.ts';
import { addPerson } from '../../worker/db/people.ts';
import type { Pot, Purse } from '../../worker/db/spending.ts';
import type { App, Bindings, Person } from '../../worker/env.ts';
import { explain } from '../../worker/guard.ts';
import { make } from '../../worker/routes/make.ts';

/** What the tests of the paid path share. Every file that imports this gets an empty database. */

declare global {
  namespace Cloudflare {
    interface Env {
      MIGRATIONS: D1Migration[];
    }
  }
}

beforeAll(() => applyD1Migrations(env.DB, env.MIGRATIONS));

export const newPerson = (pot: Pot = 'public') => addPerson(env.DB, crypto.randomUUID(), pot);

type Body = { json: unknown } | { mp3: ArrayBuffer } | undefined;

/** Sends a request the way the app will: `make` under /api, and `me` set from the cookie. */
export async function send(
  me: Person | null,
  method: string,
  path: string,
  body?: Body,
  bindings: Bindings = env,
) {
  const app = new Hono<App>();
  app.use(async (c, next) => {
    c.set('me', me);
    await next();
  });
  app.route('/api', make);
  app.onError(explain);
  const context = createExecutionContext();
  const reply = await app.request(
    `/api${path}`,
    {
      method,
      headers: body && 'json' in body ? { 'content-type': 'application/json' } : undefined,
      body: body && ('json' in body ? JSON.stringify(body.json) : body.mp3),
    },
    bindings,
    context,
  );
  await waitOnExecutionContext(context);
  return reply;
}

export async function startTelling(me: Person): Promise<string> {
  const id = crypto.randomUUID();
  const start = { id, story: 'bade-bhai-sahab', part: 1, consent: CONSENT };
  await send(me, 'POST', '/tellings', { json: start });
  return id;
}

/** Silent MP3 frames of 36 ms: 8 kbit/s at 16 kHz. */
export function silence(secs: number): ArrayBuffer {
  const frames = new Uint8Array(36 * Math.round(secs / 0.036));
  for (let at = 0; at < frames.length; at += 36) frames.set([0xff, 0xf3, 0x18, 0xc4], at);
  return frames.buffer;
}

/** What a pot has paid so far, in paise or cents. */
export async function spent(purse: Purse): Promise<number> {
  const sql = 'SELECT total_used FROM pots WHERE id=?1';
  return (await env.DB.prepare(sql).bind(purse).first<number>('total_used')) ?? 0;
}
