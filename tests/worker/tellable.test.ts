import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyVideo, Me, NewBook, Prepared, TellingView } from '../../shared/api.ts';
import type { Block, Chapter } from '../../shared/book.ts';
import { CONSENT } from '../../shared/consent.ts';
import { EMPTY_STAGE } from '../../shared/story.ts';
import { BLOCK_LETTERS } from '../../shared/upload.ts';
import { readBookFile } from '../../worker/files.ts';
import { questionFor } from '../../worker/make/questions.ts';
import { START } from '../../worker/make/simpler.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { NEW_BOOK, newId, sendChapter, share, start, TEXT, tell, upload } from './an-upload.ts';
import { Browser, joinFamily, person } from './helpers.ts';

/** A section of an uploaded book is made tellable when its owner wants to tell it. */

beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => {
  trouble.clear();
  vi.restoreAllMocks();
});

const ask = (owner: Browser, book: string, n: number | string) =>
  owner.send('POST', `/api/books/${book}/sections/${n}`);
const makeReady = async (owner: Browser, book: string, n: number) =>
  (await ask(owner, book, n)).json<Prepared>();
const begin = (owner: Browser, story: string, part: number) =>
  owner.status('POST', '/api/tellings', { json: { id: crypto.randomUUID(), story, part, consent: CONSENT } });

const spent = (pot: string) =>
  env.DB.prepare('SELECT total_used AS n FROM pots WHERE id=?1').bind(pot).first<number>('n');
const filesOf = async (book: string) =>
  (await env.MEDIA.list({ prefix: `b/${book}/` })).objects.map(({ key }) => key.split('/')[2]);
/** What was asked about a book, without the hash of the text. */
async function stepsOf(book: string): Promise<string[]> {
  const sql = 'SELECT step FROM book_jobs WHERE book_id=?1 ORDER BY step';
  const { results } = await env.DB.prepare(sql).bind(book).all<{ step: string }>();
  return results.map(({ step }) => step.replace(/-[0-9a-f]{64}/, ''));
}

/** The made-up book with other words in its second chapter. */
async function uploadWith(owner: Browser, second: Block[], first: Chapter = TEXT[0] as Chapter) {
  const { id } = await (await start(owner)).json<{ id: string }>();
  await sendChapter(owner, id, 1, first);
  expect(await sendChapter(owner, id, 2, { blocks: second })).toBe(204);
  return id;
}
const p = (t: string): Block => ({ k: 'p', t });

describe('a section that its owner wants to tell', () => {
  it('gets a first line, a question and a stage, and can then be told', async () => {
    const owner = await person();
    const book = await upload(owner);
    expect(await begin(owner, book, 102)).toBe(400);

    const ready = await makeReady(owner, book, 102);
    expect(ready).toMatchObject({
      tellable: true,
      start: { en: 'So there was this house…', hi: 'तो एक घर था…' },
      question: questionFor(102, 'a_puzzle_or_clue'),
      stage: { hint: 'thing-old-lamp' },
      onlyFamily: false,
    });
    expect(await begin(owner, book, 102)).toBe(204);
    expect(await begin(owner, book, 101)).toBe(400);
    const cue = await readBookFile(env.MEDIA, book, 'cue-102');
    expect(cue?.scenes.map(({ id }) => id)).toEqual(['scene_1', 'scene_2', 'scene_3', 'scene_4']);
  });

  it('is paid for once, from the pot for uploads, and the chapter and the book only for its first', async () => {
    const owner = await person();
    const [first, second] = TEXT;
    const names = p('Then old Mira came. They asked Mira for a thread.');
    const book = await uploadWith(owner, second?.blocks ?? [], { blocks: [...(first?.blocks ?? []), names] });
    const ready = await Promise.all([makeReady(owner, book, 101), makeReady(owner, book, 101)]);
    expect(ready[0]).toEqual(ready[1]);
    const each = (n: number) => [`check-${n}`, `said-invite-${n}`, `said-scenes-${n}`, `said-words-${n}`];
    const once = (steps: string[]) =>
      steps.map((step) => (step.startsWith('check') ? step : `${step}:sarvam-105b`));
    const ofBook = ['said-kind', 'said-others-1', 'said-people-1'];
    expect(await stepsOf(book)).toEqual(once([...each(101), ...ofBook]).toSorted());
    const cost = (await spent('sarvam:uploads')) ?? 0;
    expect(cost).toBeGreaterThan(0);
    expect(cost).toBeLessThan(40);

    expect(await makeReady(owner, book, 101)).toEqual(ready[0]);
    expect(await spent('sarvam:uploads')).toBe(cost);
    await makeReady(owner, book, 102);
    expect(await stepsOf(book)).toEqual(once([...each(101), ...each(102), ...ofBook]).toSorted());
    expect([await spent('sarvam:public'), await spent('sarvam:translation')]).toEqual([0, 0]);
  });

  it('is paid from the pot of the judges for a judge', async () => {
    const judge = new Browser();
    judge.id = (await (await judge.send('POST', '/api/me', { json: { judge: 'test-judge' } })).json<Me>()).id;
    await makeReady(judge, await upload(judge), 101);
    expect(await spent('sarvam:judge')).toBeGreaterThan(0);
    expect(await spent('sarvam:uploads')).toBe(0);
  });

  it('needs only its own chapter', async () => {
    const owner = await person();
    const { id } = await (await start(owner)).json<{ id: string }>();
    await sendChapter(owner, id, 2);
    expect((await ask(owner, id, 101)).status).toBe(404);
    expect(await makeReady(owner, id, 201)).toMatchObject({ tellable: true });
  });

  it('is there for nobody else, and not in other books', async () => {
    const [owner, other] = [await person(), await person()];
    const book = await upload(owner);
    expect((await ask(other, book, 101)).status).toBe(404);
    expect((await ask(new Browser(), book, 101)).status).toBe(404);
    for (const n of [0, 103, 301, 'hi']) expect((await ask(owner, book, n)).status).toBe(404);
    expect((await ask(owner, 'alice', 301)).status).toBe(404);
    expect(await stepsOf(book)).toEqual([]);
  });

  it('can’t be told when there are no words in it', async () => {
    const owner = await person();
    const book = await uploadWith(owner, [{ k: 'h2', t: 'The end' }]);
    expect((await ask(owner, book, 201)).status).toBe(400);
  });

  it('costs no more than a long section of ours, however long it is', async () => {
    const owner = await person();
    const chapters = [{ title: '', words: 100 }];
    const sections: NewBook['sections'] = [{ n: 101, from: [0, 0], words: 100 }];
    const { id } = await (await start(owner, { chapters, sections })).json<{ id: string }>();
    await sendChapter(owner, id, 1, {
      blocks: Array.from({ length: 40 }, () => p('a'.repeat(BLOCK_LETTERS))),
    });
    expect(await makeReady(owner, id, 101)).toMatchObject({ tellable: true });
    expect(await spent('sarvam:uploads')).toBeLessThan(80);
  });

  it('writes no word of the book into the database or the log', async () => {
    const log = vi.spyOn(console, 'log');
    const owner = await person();
    const book = await upload(owner);
    await makeReady(owner, book, 101);
    const jobs = await env.DB.prepare('SELECT * FROM book_jobs').all();
    expect(JSON.stringify([jobs.results, log.mock.calls])).not.toMatch(/fox|needle|lamp/i);
  });

  it('leaves nothing behind when the book is deleted meanwhile', async () => {
    const owner = await person();
    const book = await upload(owner);
    trouble.set('prism', 'slow');
    const asking = ask(owner, book, 101);
    await vi.waitFor(async () => expect(await filesOf(book)).toContain('kind.json'));
    expect(await owner.status('DELETE', `/api/books/${book}`)).toBe(204);
    await asking;
    expect(await filesOf(book)).toEqual([]);
  }, 20_000);
});

describe('when Sarvam doesn’t help', () => {
  const SIMPLER = { tellable: true, start: START, question: questionFor(101), stage: EMPTY_STAGE };
  const withoutHelp = async () => {
    const owner = await person();
    const book = await upload(owner);
    expect(await makeReady(owner, book, 101)).toEqual({ ...SIMPLER, onlyFamily: false });
    expect(await begin(owner, book, 101)).toBe(204);
    const cue = await readBookFile(env.MEDIA, book, 'cue-101');
    expect(cue?.scenes[0]?.when).toMatch(/^A fox had a coat with a hole/);
    return { owner, book };
  };

  it.each(['refused', 'broken'] as const)('a section can still be told: %s', async (how) => {
    trouble.set('sarvam-105b', how).set('sarvam-105b-conversations', how).set('prism', how);
    await withoutHelp();
  });

  it('nor when the pot is empty', async () => {
    await env.DB.prepare(`UPDATE pots SET total_used=total_cap WHERE id='sarvam:uploads'`).run();
    await withoutHelp();
  });

  it('asks the smaller model when the first one fails', async () => {
    trouble.set('sarvam-105b', 'broken');
    const owner = await person();
    expect(await makeReady(owner, await upload(owner), 101)).toMatchObject({
      start: { en: 'So there was this house…' },
    });
  });

  it('has large words instead of puppets until someone has checked it', async () => {
    trouble.set('prism', 'refused');
    const owner = await person();
    expect(await makeReady(owner, await upload(owner), 101)).toMatchObject({
      start: { en: 'So there was this house…' },
      stage: EMPTY_STAGE,
      onlyFamily: false,
    });
  });
});

describe('what is not for telling', () => {
  it('is all of a holy book', async () => {
    const owner = await person();
    const [first] = TEXT;
    const psalms = { blocks: [p('A psalm of the morning.'), ...(first?.blocks.slice(1) ?? [])] };
    const book = await uploadWith(owner, TEXT[1]?.blocks ?? [], psalms);
    for (const n of [101, 201])
      expect(await makeReady(owner, book, n)).toEqual({ tellable: false, all: true });
    expect(await begin(owner, book, 101)).toBe(400);
    // Who is in a chapter was asked beside the kind of the book, as someone was waiting.
    expect((await stepsOf(book)).filter((step) => step.startsWith('said'))).toEqual([
      'said-kind:sarvam-105b',
      'said-others-1:sarvam-105b',
      'said-others-2:sarvam-105b',
    ]);
  });

  it('is a holy section in another book', async () => {
    const owner = await person();
    const book = await uploadWith(owner, [p('They sang a psalm.')]);
    expect(await makeReady(owner, book, 201)).toEqual({ tellable: false, all: false });
    expect(await makeReady(owner, book, 101)).toMatchObject({ tellable: true });
    expect(await begin(owner, book, 201)).toBe(400);
  });

  it('is only that section while the first page is on its way', async () => {
    const owner = await person();
    const id = newId();
    await start(owner, { id });
    await sendChapter(owner, id, 2, { blocks: [p('They sang a psalm.')] });
    expect(await makeReady(owner, id, 201)).toEqual({ tellable: false, all: false });
    await sendChapter(owner, id, 1);
    expect(await makeReady(owner, id, 101)).toMatchObject({ tellable: true });
  });

  it('is a video for everyone, of a section that everyone should not hear', async () => {
    const [owner, uncle] = [await person('मीरा'), await person('चाचा')];
    const book = await uploadWith(owner, [p('An obscene song.')]);
    const ready = await makeReady(owner, book, 201);
    expect(ready).toMatchObject({ start: START, stage: EMPTY_STAGE, onlyFamily: true });
    expect((await stepsOf(book)).filter((step) => /scenes|invite|words/.test(step))).toEqual([]);

    const id = await tell(owner, book, 201);
    expect((await share(owner, id)).status).toBe(400);
    expect((await share(owner, id, 'family')).status).toBe(200);
    await joinFamily(owner, uncle);
    const { book: seen } = await uncle.read<FamilyVideo>(`/api/tellings/${id}/answers`);
    expect(seen).toMatchObject({ title: NEW_BOOK.title, onlyFamily: true });

    const other = await tell(owner, book, 201);
    await owner.send('DELETE', `/api/books/${book}`);
    expect((await owner.read<TellingView>(`/api/tellings/${other}`)).book).toMatchObject({
      onlyFamily: true,
    });
    expect((await share(owner, other)).status).toBe(400);
  });
});

it('is resumed under the id that the phone gave the book', async () => {
  const owner = await person();
  const id = newId();
  await start(owner, { id });
  await sendChapter(owner, id, 1);
  await makeReady(owner, id, 101);
  expect(await (await start(owner, { id })).json()).toMatchObject({ id, state: 'sending', has: [1] });
  await sendChapter(owner, id, 2);
  expect(await makeReady(owner, id, 201)).toMatchObject({ tellable: true });
});
