import { env } from 'cloudflare:workers';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Heard, MakeTelling, Refusal } from '../../shared/api.ts';
import { CONSENT } from '../../shared/consent.ts';
import { isFiller } from '../../shared/cut.ts';
import { ANSWER, type Cast, type Telling, type Thing } from '../../shared/telling.ts';
import { owned } from '../../worker/db/tellings.ts';
import type { Person } from '../../worker/env.ts';
import { folder, readJson, removeAll } from '../../worker/files.ts';
import { isSafe } from '../../worker/make/safety.ts';
import { inRecording } from '../../worker/make/transcribe.ts';
import { type Trouble, trouble } from '../../worker/paid/fake.ts';
import { newPerson, send, silence, spent, startTelling } from './teller.ts';

const STORY = { story: 'bade-bhai-sahab', part: 1, consent: CONSENT };
const IN_STORY_ORDER = ['study', 'field', 'scolding', 'timetable', 'results'];

let me: Person;
beforeAll(async () => {
  me = await newPerson('testing');
});
beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => trouble.clear());

const why = async (reply: Response) => [reply.status, (await reply.json<{ error: Refusal }>()).error];
const scenesOf = ({ lines }: Telling) => lines.map(({ scene }) => scene);

const sendPiece = (id: string, n: number, at: number, secs = 20) =>
  send(me, 'PUT', `/tellings/${id}/pieces/${n}?at=${at}`, { mp3: silence(secs) });

/** 20 s of telling, then a spoken answer and its silence. */
const RECORDING: MakeTelling = { pieces: 1, cuts: [], secs: 28, loud: '0123456789', answerAt: 20 };
const makeIt = (id: string, made: Partial<MakeTelling> = {}) =>
  send(me, 'POST', `/tellings/${id}/make`, { json: { ...RECORDING, ...made } });

/** Everything a phone sends before the video, and then the telling. */
async function tellIt(made: Partial<MakeTelling> = {}): Promise<Telling> {
  const id = await startTelling(me);
  await sendPiece(id, 0, 0);
  await send(me, 'POST', `/tellings/${id}/scenes`, { json: { pieces: 1 } });
  await sendPiece(id, 6, 20, 4);
  return (await makeIt(id, made)).json<Telling>();
}

function expectWhole({ words, lines, audio }: Telling) {
  expect(lines[0]?.from).toBe(0);
  expect(lines.at(-1)?.to).toBe(words.length - 1);
  for (const [i, { from }] of lines.entries()) if (i) expect(from).toBe((lines[i - 1]?.to ?? 0) + 1);
  for (const { s, e } of words) expect(0 <= s && s <= e && e <= audio.secs).toBe(true);
}

describe('from a voice to a telling', () => {
  it('makes captions, scenes, the answer and its thing', async () => {
    const telling = await tellIt();
    expectWhole(telling);
    expect(scenesOf(telling)).toEqual([...IN_STORY_ORDER, ANSWER]);
    expect(telling).toMatchObject({ v: 1, lang: 'hi-IN', by: '', answerAt: 20 });
    expect(telling.audio).toMatchObject({ secs: 28, voice: 'own', loud: '0123456789' });
    expect(telling.thing).toEqual({ said: 'cricket', name: 'cricket bat', state: 'drawing' });
    expect(telling.words.filter(({ w }) => isFiller(w))).toEqual([]);
  });

  it('pays once for each step, however often the phone asks', async () => {
    const telling = await tellIt();
    const cost = await spent('sarvam:testing');
    // Two pieces, and four questions: the scenes, the feelings, the brothers and the thing.
    expect(cost).toBe(50 + 50 + 4 * 5);
    const piece = await (await sendPiece(telling.id, 0, 0)).json<Heard>();
    expect(piece).toEqual(await readJson(env.MEDIA, telling.id, 'piece-0'));
    await send(me, 'POST', `/tellings/${telling.id}/scenes`, { json: { pieces: 1 } });
    const again = await Promise.all([makeIt(telling.id, { secs: 90 }), makeIt(telling.id)]);
    for (const reply of again) expect(await reply.json()).toEqual(telling);
    expect(await spent('sarvam:testing')).toBe(cost);
  });

  it('gives times in the recording, and finds the fillers', async () => {
    const id = await startTelling(me);
    const { words, fillers } = await (await sendPiece(id, 1, 25.5)).json<Heard>();
    expect(words[0]).toMatchObject({ w: 'तो', s: 25.5 });
    expect(words[1]?.s).toBeCloseTo(25.5 + 20 / 53 - 0.069);
    expect(fillers).toHaveLength(2);
    expect(fillers[0]?.[0]).toBeGreaterThan(25.5);
  });

  it('moves every word to match the cuts', async () => {
    const whole = await tellIt();
    const cut = await tellIt({ cuts: [[2, 5]], secs: 25, answerAt: 17 });
    expectWhole(cut);
    const [before, after] = [whole, cut].map(({ words }) => words.find(({ w }) => w === 'timetable')?.s ?? 0);
    expect(after).toBeCloseTo((before ?? 0) - 3);
    expect(cut.words.findLast(({ w }) => w.startsWith('हो'))?.e).toBeLessThanOrEqual(17);
  });

  it('matches the scenes itself when nobody asked for them before', async () => {
    const id = await startTelling(me);
    await sendPiece(id, 0, 0);
    const telling = await (await makeIt(id, { secs: 20, answerAt: undefined })).json<Telling>();
    expect(scenesOf(telling)).toEqual(IN_STORY_ORDER);
    expect(telling.thing).toBeUndefined();
  });

  it('gives a word without a time its share of the gap', () => {
    const word = (text: string, start: number | null = null, end = start) => ({ text, start, end });
    const spoken = [word('एक', 1.069, 1.369), word('दिन'), word('वो'), word('गया', 2.069, 2.4), word('बस')];
    const times = inRecording(spoken, 10, 28).map(({ s, e }) => [s, e]);
    const close = (...numbers: number[]) => numbers.map((number) => expect.closeTo(number));
    expect(times).toEqual([
      close(11, 11.3),
      close(11.3, 11.65),
      close(11.65, 12),
      close(12, 12.331),
      close(12.331, 12.931),
    ]);
  });
});

describe('never a dead end', () => {
  it('Saaras fails: their voice over the scenes in story order', async () => {
    trouble.set('codemix', 'refused');
    const id = await startTelling(me);
    expect(await why(await sendPiece(id, 0, 0))).toEqual([502, 'failed']);
    const telling = await (await makeIt(id)).json<Telling>();
    expectWhole(telling);
    expect(scenesOf(telling)).toEqual([...IN_STORY_ORDER, ANSWER]);
    expect(telling.words.every(({ w }) => w === '')).toBe(true);
    expect(telling.audio.voice).toBe('own');
  });

  it('Saaras hears nothing: the same', async () => {
    trouble.set('codemix', 'empty');
    const telling = await tellIt();
    expect(scenesOf(telling)).toEqual([...IN_STORY_ORDER, ANSWER]);
  });

  it('the search for fillers fails: captions as usual', async () => {
    trouble.set('verbatim', 'broken');
    const id = await startTelling(me);
    const { words, fillers } = await (await sendPiece(id, 0, 0)).json<Heard>();
    expect(words.length).toBeGreaterThan(30);
    expect(fillers).toEqual([]);
  });

  it('105B writes blank lines: the smaller model answers', async () => {
    trouble.set('sarvam-105b', 'broken');
    const telling = await tellIt();
    expect(scenesOf(telling)).toEqual([...IN_STORY_ORDER, ANSWER]);
    expect(telling.thing?.said).toBe('cricket');
  });

  it('both models fail: key words, and no thing', async () => {
    trouble.set('sarvam-105b', 'broken').set('sarvam-105b-conversations', 'refused');
    const telling = await tellIt();
    expect(scenesOf(telling)).toEqual([...IN_STORY_ORDER, ANSWER]);
    expect(telling.thing).toBeUndefined();
  });

  it('both models are slow: the video still starts after 3 s', async () => {
    trouble.set('sarvam-105b', 'slow').set('sarvam-105b-conversations', 'slow');
    const id = await startTelling(me);
    await sendPiece(id, 0, 0);
    const start = Date.now();
    const telling = await (await makeIt(id)).json<Telling>();
    expect(Date.now() - start).toBeLessThan(3500);
    expect(scenesOf(telling)).toEqual([...IN_STORY_ORDER, ANSWER]);
  });

  it('no money left: refuses the piece, and still makes the video', async () => {
    await env.DB.prepare('UPDATE pots SET enabled=0').run();
    const id = await startTelling(me);
    expect(await why(await sendPiece(id, 0, 0))).toEqual([429, 'full']);
    expect((await makeIt(id)).status).toBe(200);
  });

  it('no microphone: Bulbul reads what they typed, once', async () => {
    // Not the pot of the test before: its slow questions may still be running.
    const judge = await newPerson('judge');
    const id = await startTelling(judge);
    const read = () =>
      send(judge, 'POST', `/tellings/${id}/speak`, { json: { text: 'दो भाई थे। एक फ़ेल हो गया।' } });
    const first = await read();
    expect(first.headers.get('content-type')).toBe('audio/mpeg');
    expect(await (await read()).arrayBuffer()).toEqual(await first.arrayBuffer());
    expect(await spent('sarvam:judge')).toBe(60);
    await send(judge, 'PUT', `/tellings/${id}/pieces/0?at=0`, { mp3: silence(20) });
    const made = await send(judge, 'POST', `/tellings/${id}/make`, { json: RECORDING });
    expect((await made.json<Telling>()).audio.voice).toBe('bolbo');
  });

  it('the credits are used up: still their own voice, and nothing is paid', async () => {
    for (const service of ['codemix', 'verbatim', 'sarvam-105b', 'sarvam-105b-conversations'] as const)
      trouble.set(service, 'unpaid');
    const id = await startTelling(me);
    expect(await why(await sendPiece(id, 0, 0))).toEqual([503, 'resting']);
    const telling = await (await makeIt(id)).json<Telling>();
    expectWhole(telling);
    expect(telling.audio.voice).toBe('own');
    expect(await spent('sarvam:testing')).toBe(0);
    // The next one is as good as ever once there are new credits.
    trouble.clear();
    expect((await sendPiece(id, 0, 0)).status).toBe(200);
  });

  it('Bulbul fails: captions of what they typed, without a voice', async () => {
    trouble.set('bulbul', 'refused');
    const id = await startTelling(me);
    const text = 'दो भाई थे, बड़ा हमेशा पढ़ता। छोटा field में खेलता। फिर results आए, एक फ़ेल।';
    expect(await why(await send(me, 'POST', `/tellings/${id}/speak`, { json: { text } }))).toEqual([
      502,
      'failed',
    ]);
    const made = { pieces: 0, text, secs: 16, answerAt: undefined };
    const telling = await (await makeIt(id, made)).json<Telling>();
    expectWhole(telling);
    expect(telling.audio.voice).toBe('none');
    expect(telling.words.map(({ w }) => w).join(' ')).toBe(text);
  });

  it('a typed answer: its words over the silence at the end', async () => {
    const id = await startTelling(me);
    await sendPiece(id, 0, 0);
    const telling = await (await makeIt(id, { secs: 24, answerText: 'आम खाना' })).json<Telling>();
    expect(telling.words.slice(-2)).toEqual([
      { w: 'आम', s: 20, e: expect.closeTo(21.5, 0) },
      { w: 'खाना', s: expect.closeTo(21.5, 0), e: 24 },
    ]);
    expect(telling.thing).toEqual({ said: 'आम', name: 'mango', state: 'drawing' });
  });

  it('a person in the answer is never drawn', async () => {
    const id = await startTelling(me);
    const telling = await (await makeIt(id, { answerText: 'मेरी माँ' })).json<Telling>();
    expect(telling.thing).toBeUndefined();
  });
});

describe('drawing', () => {
  const draw = async (id: string) => (await send(me, 'POST', `/tellings/${id}/draw`)).json<Thing>();

  it('draws the thing once', async () => {
    const { id } = await tellIt();
    const ready = {
      said: 'cricket',
      name: 'cricket bat',
      state: 'ready',
      picture: `/api/media/${id}/picture`,
    };
    expect(await draw(id)).toEqual(ready);
    expect(await draw(id)).toEqual(ready);
    expect(await spent('draw:testing')).toBe(1);
    const picture = await env.MEDIA.head(`${folder(id)}picture`);
    expect(picture?.httpMetadata?.contentType).toBe('image/png');
  });

  it('keeps their word on its card when drawing fails, and can try again', async () => {
    trouble.set('flux', 'refused');
    const { id } = await tellIt();
    expect(await draw(id)).toEqual({ said: 'cricket', name: 'cricket bat', state: 'word' });
    expect(await readJson(env.MEDIA, id, 'thing')).toEqual({
      said: 'cricket',
      name: 'cricket bat',
      state: 'word',
    });
    trouble.clear();
    expect((await draw(id)).state).toBe('ready');
  });

  it('calls nothing without a thing or without money', async () => {
    const { id } = await tellIt({ answerText: 'कुछ नहीं' });
    expect(await draw(id)).toEqual({ said: '', state: 'word' });
    await env.DB.prepare(`UPDATE pots SET enabled=0 WHERE id='draw:testing'`).run();
    expect(await draw((await tellIt()).id)).toEqual({ said: 'cricket', name: 'cricket bat', state: 'word' });
    expect(await spent('draw:testing')).toBe(0);
  });

  it('leaves nothing behind when the telling is deleted meanwhile', async () => {
    const { id } = await tellIt();
    const deletedFirst = new Proxy(env.MEDIA, {
      get: (media, name: keyof R2Bucket) =>
        name === 'put'
          ? async (...args: Parameters<R2Bucket['put']>) => {
              await env.DB.prepare('DELETE FROM tellings WHERE id=?1').bind(id).run();
              await removeAll(media, id);
              return media.put(...args);
            }
          : media[name].bind(media),
    });
    await send(me, 'POST', `/tellings/${id}/draw`, undefined, { ...env, MEDIA: deletedFirst });
    expect((await env.MEDIA.list({ prefix: folder(id) })).objects).toEqual([]);
  });
});

describe('how a telling looks', () => {
  const typed = async (text: string) => {
    const made = { pieces: 0, text, answerAt: undefined };
    return (await makeIt(await startTelling(me), made)).json<Telling>();
  };

  it('follows the feeling of the telling', async () => {
    expect((await tellIt()).look).toEqual({ mood: 'plain', size: {} });
    expect((await typed('मुझे भैया से बहुत डर लगता था')).look).toEqual({
      mood: 'scary',
      size: { elder: 'towering' },
    });
    expect((await typed('सब भैया पर हँसते थे')).look).toEqual({ mood: 'funny', size: { elder: 'small' } });
  });

  it('is plain when Prism fails', async () => {
    trouble.set('prism', 'refused');
    expect((await typed('मुझे डर लगता था')).look).toEqual({ mood: 'plain', size: {} });
  });
});

describe("the teller's own characters", () => {
  const told = async (teller: Person) => {
    const id = await startTelling(teller);
    await send(teller, 'PUT', `/tellings/${id}/pieces/0?at=0`, { mp3: silence(20) });
    return id;
  };
  const castOf = async (teller: Person, id: string) =>
    (await send(teller, 'POST', `/tellings/${id}/cast`, { json: { pieces: 1 } })).json<Cast>();
  const whole = (id: string) => ({
    elder: `/api/media/${id}/cast-elder`,
    boy: `/api/media/${id}/cast-boy`,
  });
  const drawn = async (id: string, name: 'elder' | 'boy') =>
    (await env.MEDIA.head(`${folder(id)}cast-${name}`))?.etag;

  it('are drawn once, both at the same time', async () => {
    const teller = await newPerson('testing');
    const id = await told(teller);
    const both = await Promise.all([castOf(teller, id), castOf(teller, id)]);
    expect(both).toEqual([whole(id), whole(id)]);
    expect(await spent('draw:testing')).toBe(2);
    expect((await env.MEDIA.head(`${folder(id)}cast-boy`))?.httpMetadata?.contentType).toBe('image/jpeg');
  });

  it("are kept for this teller's next telling, and for nobody else's", async () => {
    const [teller, other] = await Promise.all([newPerson('testing'), newPerson('testing')]);
    const first = await told(teller);
    await castOf(teller, first);
    const next = await told(teller);
    expect(await castOf(teller, next)).toEqual(whole(next));
    expect(await drawn(next, 'elder')).toBe(await drawn(first, 'elder'));
    expect(await spent('draw:testing')).toBe(2);
    await castOf(other, await told(other));
    expect(await spent('draw:testing')).toBe(4);
  });

  it('stay with a telling when the one they were drawn for is deleted', async () => {
    const teller = await newPerson('testing');
    const [first, next] = [await told(teller), await told(teller)];
    await castOf(teller, first);
    await castOf(teller, next);
    await removeAll(env.MEDIA, first);
    expect(await drawn(next, 'boy')).toBeDefined();
  });

  it("leave the part to the story's puppets when they can't be drawn, and can be tried again", async () => {
    const teller = await newPerson('testing');
    const id = await told(teller);
    trouble.set('flux', 'refused');
    expect(await castOf(teller, id)).toEqual({});
    trouble.clear();
    expect(await castOf(teller, id)).toEqual(whole(id));
  });

  it('cost nothing when nobody was heard, or without money', async () => {
    const teller = await newPerson('testing');
    expect(await castOf(teller, await startTelling(teller))).toEqual({});
    await env.DB.prepare(`UPDATE pots SET enabled=0 WHERE id='draw:testing'`).run();
    expect(await castOf(teller, await told(teller))).toEqual({});
    expect(await spent('draw:testing')).toBe(0);
  });
});

describe('the final voice', () => {
  const upload = (id: string, mp3: ArrayBuffer) => send(me, 'PUT', `/tellings/${id}/voice`, { mp3 });

  it('is written once, and finishes the telling', async () => {
    const { id } = await tellIt();
    expect((await upload(id, silence(28))).status).toBe(204);
    expect((await owned(env.DB, me.id, id))?.ms).toBeCloseTo(28_000, -2);
    expect((await upload(id, silence(10))).status).toBe(204);
    expect((await env.MEDIA.head(`${folder(id)}voice.mp3`))?.size).toBe(silence(28).byteLength);
    expect((await owned(env.DB, me.id, id))?.ms).toBeCloseTo(28_000, -2);
  });

  it('can be as long as the phone lets anyone talk', async () => {
    const id = await startTelling(me);
    // Two minutes of telling, 20 s of answer and 4 s of silence, each stopped a little late.
    expect((await upload(id, silence(144.3))).status).toBe(204);
  });

  it('has to be an MP3 of a sensible size', async () => {
    const id = await startTelling(me);
    const page = new TextEncoder().encode('<script>alert(1)</script>').buffer;
    const hidden = new Uint8Array([...new Uint8Array(silence(1)), ...new Uint8Array(page)]).buffer;
    for (const mp3 of [page, hidden, new ArrayBuffer(0), silence(200)])
      expect(await why(await upload(id, mp3))).toEqual([400, 'bad']);
    expect((await owned(env.DB, me.id, id))?.ms).toBeNull();
  });

  it('refuses a piece that Saaras would refuse, before paying', async () => {
    const id = await startTelling(me);
    expect(await why(await sendPiece(id, 0, 0, 31))).toEqual([400, 'bad']);
    expect(await why(await sendPiece(id, 7, 0))).toEqual([400, 'bad']);
    expect(await spent('sarvam:testing')).toBe(0);
  });
});

describe('starting', () => {
  const start = (who: Person, id: string, changes = {}) =>
    send(who, 'POST', '/tellings', { json: { id, ...STORY, ...changes } });

  it('counts the same telling once, and stops after five a day', async () => {
    const teller = await newPerson();
    const first = crypto.randomUUID();
    for (let i = 0; i < 3; i++) expect((await start(teller, first)).status).toBe(204);
    for (let i = 0; i < 4; i++) expect((await start(teller, crypto.randomUUID())).status).toBe(204);
    const sixth = crypto.randomUUID();
    expect(await why(await start(teller, sixth))).toEqual([429, 'day']);
    expect(await owned(env.DB, teller.id, sixth)).toBeNull();
    expect((await start(teller, first)).status).toBe(204);
  });

  it('keeps what they agreed to, on a page that was open when the words changed', async () => {
    const id = crypto.randomUUID();
    expect((await start(me, id, { consent: CONSENT - 1 })).status).toBe(204);
    expect((await owned(env.DB, me.id, id))?.consent).toBe(CONSENT - 1);
  });

  it('refuses a consent that is not one, a part without scenes and an id that is not one', async () => {
    const id = crypto.randomUUID();
    for (const consent of [0, CONSENT + 1])
      expect(await why(await start(me, id, { consent }))).toEqual([400, 'bad']);
    expect(await why(await start(me, id, { part: 9 }))).toEqual([400, 'bad']);
    expect(await why(await start(me, '../someone'))).toEqual([400, 'bad']);
  });

  it('hides a telling from everyone but its teller', async () => {
    const stranger = await newPerson();
    const { id } = await tellIt();
    expect(await why(await start(stranger, id))).toEqual([404, 'gone']);
    const requests: Parameters<typeof send>[] = [
      [stranger, 'PUT', `/tellings/${id}/pieces/0?at=0`, { mp3: silence(1) }],
      [stranger, 'PUT', `/tellings/${id}/voice`, { mp3: silence(1) }],
      [stranger, 'POST', `/tellings/${id}/scenes`, { json: { pieces: 1 } }],
      [stranger, 'POST', `/tellings/${id}/make`, { json: RECORDING }],
      [stranger, 'POST', `/tellings/${id}/speak`, { json: { text: 'a' } }],
      [stranger, 'POST', `/tellings/${id}/draw`],
      [stranger, 'POST', `/tellings/${id}/cast`],
      [stranger, 'POST', `/tellings/${id}/answers`, { json: { id, consent: CONSENT } }],
      [null, 'POST', `/tellings/${id}/draw`],
    ];
    for (const request of requests) expect(await why(await send(...request))).toEqual([404, 'gone']);
  });
});

describe('a family answer', () => {
  const share = (id: string, audience: string) =>
    env.DB.prepare(`UPDATE tellings SET audience=?2, review='passed', ms=1000, shared_at=1 WHERE id=?1`)
      .bind(id, audience)
      .run();
  const answer = (who: Person, telling: string, id: string) =>
    send(who, 'POST', `/tellings/${telling}/answers`, { json: { id, consent: CONSENT } });

  async function family() {
    const { id } = await tellIt();
    await share(id, 'family');
    const relative = await newPerson();
    await env.DB.prepare('INSERT INTO members VALUES (?1,?2)').bind(me.id, relative.id).run();
    return { telling: id, relative };
  }

  it('becomes a telling with only an answer in it', async () => {
    const { telling, relative } = await family();
    const id = crypto.randomUUID();
    expect((await answer(relative, telling, id)).status).toBe(204);
    expect((await owned(env.DB, relative.id, id))?.space_id).toBe(me.id);
    await send(relative, 'PUT', `/tellings/${id}/pieces/6?at=0`, { mp3: silence(5) });
    const made = { ...RECORDING, pieces: 0, secs: 9, answerAt: 0 };
    const reply = await send(relative, 'POST', `/tellings/${id}/make`, { json: made });
    const film = await reply.json<Telling>();
    expectWhole(film);
    expect(scenesOf(film)).toEqual([ANSWER]);
    expect(film.thing?.said).toBe('cricket');
  });

  it('is allowed once each, but one left halfway can be started again', async () => {
    const { telling, relative } = await family();
    const [halfway, finished] = [crypto.randomUUID(), crypto.randomUUID()];
    await answer(relative, telling, halfway);
    expect((await answer(relative, telling, finished)).status).toBe(204);
    expect(await owned(env.DB, relative.id, halfway)).toBeNull();
    await send(relative, 'PUT', `/tellings/${finished}/voice`, { mp3: silence(5) });
    expect((await answer(relative, telling, finished)).status).toBe(204);
    expect(await why(await answer(relative, telling, crypto.randomUUID()))).toEqual([404, 'gone']);
  });

  it('is refused for strangers, for the teller, and when the telling is not a family one', async () => {
    const { telling, relative } = await family();
    expect(await why(await answer(await newPerson(), telling, crypto.randomUUID()))).toEqual([404, 'gone']);
    expect(await why(await answer(me, telling, crypto.randomUUID()))).toEqual([400, 'bad']);
    await share(telling, 'everyone');
    expect(await why(await answer(relative, telling, crypto.randomUUID()))).toEqual([404, 'gone']);
  });
});

describe('the check before a post goes to everyone', () => {
  async function check(asked?: Trouble) {
    const row = await owned(env.DB, me.id, (await tellIt()).id);
    if (!row) throw new Error('the telling is gone');
    if (asked) trouble.set('prism', asked);
    return isSafe(env, row);
  }

  it('passes a telling that Prism is sure about', async () => expect(await check()).toBe(true));

  it.each(['empty', 'refused', 'broken', 'slow'] as const)(
    'holds it back when Prism is %s',
    async (asked) => {
      expect(await check(asked)).toBe(false);
    },
  );

  it('holds back a voice without words, without asking', async () => {
    trouble.set('codemix', 'empty');
    const cost = await spent('sarvam:testing');
    expect(await check()).toBe(false);
    expect((await spent('sarvam:testing')) - cost).toBe(100);
  });
});
