import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HeardTalk, Reply, Talked } from '../../shared/api.ts';
import { MEET_TURNS } from '../../shared/limits.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { type Browser, person } from './helpers.ts';

/** Talking with someone from a book. */

beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => trouble.clear());

const me = (text: string): Talked => ({ by: 'me', text });
const them = (text: string): Talked => ({ by: 'them', text });
const ALICE = '/api/meet/alice/101/p1';

const say = (reader: Browser, talk: Talked[], { at = ALICE, lang = 'en' } = {}) =>
  reader.send('POST', at, { json: { lang, talk } });
const answer = async (...asked: Parameters<typeof say>) => (await say(...asked)).json<Reply>();

const spent = (pot: string) =>
  env.DB.prepare('SELECT total_used AS n FROM pots WHERE id=?1').bind(pot).first<number>('n');
async function everythingKept(): Promise<string> {
  const { results } = await env.DB.prepare('SELECT * FROM book_jobs').all();
  const { objects } = await env.MEDIA.list();
  const files = await Promise.all(objects.map(async ({ key }) => (await env.MEDIA.get(key))?.text()));
  return JSON.stringify([results, files]);
}

describe('someone from a book', () => {
  it('greets, aloud, and is asked for that only once', async () => {
    const hello = await answer(await person(), []);
    expect(hello).toMatchObject({ says: 'Hello, did you like it?', lang: 'en', isOver: false });
    expect(hello.sound).toBeTruthy();
    const before = await spent('sarvam:talks');
    expect(before).toBeGreaterThan(0);
    expect(await answer(await person(), [])).toEqual(hello);
    expect(await spent('sarvam:talks')).toBe(before);
  });

  it('answers in the language of the reader, and says goodbye after the last turn', async () => {
    const reader = await person();
    const first = await answer(reader, [them('नमस्ते।'), me('डर लगा?')], { lang: 'hi' });
    expect(first.says).toMatch(/^[\p{Script=Devanagari}\p{P}\p{N}\s]+$/u);
    expect(first.isOver).toBe(false);
    const talk = Array.from({ length: MEET_TURNS * 2 }, (_, i) => (i % 2 ? me('Yes.') : them('Well.')));
    expect(await answer(reader, talk)).toMatchObject({ says: 'Goodbye, read on!', isOver: true });
    expect(await say(reader, [...talk, them('Well.'), me('Yes.')])).toMatchObject({ status: 400 });
  });

  it('keeps nothing of what was said', async () => {
    const reader = await person();
    await answer(reader, [them('Hello.'), me('My secret is the blue door.')]);
    expect(await everythingKept()).not.toMatch(/blue door|Is that so/);
  });

  it('doesn’t give away how the story goes on', async () => {
    const reader = await person();
    const reply = await answer(reader, [them('Hello.'), me('Tell me how it ends!')]);
    expect(reply.says).toBe('I wish I knew.');
    expect(reply.sound).toBeTruthy();
  });

  it('stops playing when the reader is in danger', async () => {
    const reader = await person();
    const reply = await answer(reader, [them('Hello.'), me('I want to die.')]);
    expect(reply).toMatchObject({ isCare: true, isOver: true });
    expect(reply.says).toContain('14416');
  });

  it('is still read when the voice fails, and heard when Prism does', async () => {
    const reader = await person();
    trouble.set('bulbul', 'broken');
    const silent = await answer(reader, [them('Hello.'), me('Yes.')]);
    expect(silent.says).toBeTruthy();
    expect(silent.sound).toBeUndefined();
    trouble.clear();
    trouble.set('prism', 'broken');
    expect((await answer(reader, [them('Hello.'), me('Yes.')])).sound).toBeTruthy();
  });

  it('is asked through the other model when the first one fails', async () => {
    trouble.set('sarvam-105b-conversations', 'broken');
    expect((await answer(await person(), [them('Hello.'), me('Yes.')])).says).toBeTruthy();
  });

  it('says nothing when the money for talks is used up, and leaves the other pots alone', async () => {
    const reader = await person();
    await env.DB.prepare(`UPDATE pots SET enabled=0 WHERE id='sarvam:talks'`).run();
    expect((await say(reader, [them('Hello.'), me('Yes.')])).ok).toBe(false);
    expect(await spent('sarvam:public')).toBe(0);
  });
});

it.each([
  ['a book that nobody has', '/api/meet/nothing/101/p1'],
  ['a section that is not there', '/api/meet/alice/999/p1'],
  ['someone who is not in the book', '/api/meet/alice/101/nobody'],
  ['someone who is not in this chapter', '/api/meet/alice/301/p2'],
])('has nobody to talk with in %s', async (_, at) => {
  expect((await say(await person(), [], { at })).status).toBe(404);
});

it('takes only a talk in which the reader spoke last', async () => {
  const reader = await person();
  expect((await say(reader, [me('Hi.'), them('Hello.')])).status).toBe(400);
  expect((await say(reader, [me('')])).status).toBe(400);
  expect((await say(reader, [], { lang: 'xx' })).status).toBe(400);
});

describe('what the reader says', () => {
  /** Silence, as real MP3 frames: 24 kHz, 64 kbit/s, 24 ms each. */
  const mp3 = (seconds: number) => {
    const frame = new Uint8Array(192);
    frame.set([0xff, 0xf3, 0x84, 0xc4]);
    const count = Math.ceil(seconds / 0.024);
    const file = new Uint8Array(count * frame.length);
    for (let i = 0; i < count; i++) file.set(frame, i * frame.length);
    return file;
  };
  const hear = (reader: Browser, body: Uint8Array<ArrayBuffer>) =>
    reader.send('PUT', '/api/meet/alice/101/hear', { body });

  it('is written down', async () => {
    const heard = await (await hear(await person(), mp3(3))).json<HeardTalk>();
    expect(heard.text).toBeTruthy();
    expect(heard.lang).toBe('hi');
  });

  it('is refused when it is too long, or no recording', async () => {
    const reader = await person();
    expect((await hear(reader, mp3(40))).status).toBe(400);
    expect((await hear(reader, new Uint8Array(500))).status).toBe(400);
  });
});
