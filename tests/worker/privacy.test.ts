import { env } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import type { FamilyVideo, Feed, Me, TellingView } from '../../shared/api.ts';
import { CONSENT, LIKENESS } from '../../shared/consent.ts';
import worker from '../../worker/index.ts';
import { NEW_BOOK, prepare, share, TEXT, tell, upload } from './an-upload.ts';
import { Browser, filesOf, joinFamily, person, told, VOICE } from './helpers.ts';

/** The most important tests here: who may see, hear or change what. */

vi.mock('../../worker/make/safety.ts', () => ({ isSafe: async () => true }));

const DAY = 24 * 3600_000;
const thing = { said: 'पतंग', state: 'ready' } as const;
const everyone = { json: { audience: 'everyone' } };
const toFamily = { json: { audience: 'family' } };

/** Everything that can be asked about one telling. */
const addresses = (id: string): [string, string, object?][] => [
  ['GET', `/api/tellings/${id}`],
  ['GET', `/api/tellings/${id}/answers`],
  ['GET', `/api/tellings/${id}/subtitles/en`],
  ['POST', `/api/tellings/${id}/subtitles/en`],
  ['PUT', `/api/tellings/${id}/likeness`, { json: { version: LIKENESS } }],
  ['POST', `/api/tellings/${id}/voices/en`],
  ['GET', `/api/media/${id}/voice-en`],
  ['GET', `/api/media/${id}/voice`],
  ['HEAD', `/api/media/${id}/voice`],
  ['GET', `/api/media/${id}/picture`],
  ['GET', `/api/media/${id}/cast-elder`],
  ['PUT', `/api/tellings/${id}/heart`],
  ['DELETE', `/api/tellings/${id}/heart`],
  ['PUT', `/api/tellings/${id}/ask`],
  ['PUT', `/api/tellings/${id}/report`],
  ['PATCH', `/api/tellings/${id}`, everyone],
  ['PUT', `/api/tellings/${id}/pieces/0?at=0`, { body: VOICE }],
  ['POST', `/api/tellings/${id}/speak`, { json: { text: 'एक बार की बात है' } }],
  ['POST', `/api/tellings/${id}/scenes`, { json: { pieces: 1 } }],
  ['POST', `/api/tellings/${id}/make`, { json: { pieces: 1, cuts: [], secs: 9, loud: '0' } }],
  ['PUT', `/api/tellings/${id}/voice`, { body: VOICE }],
  ['POST', `/api/tellings/${id}/draw`],
  ['POST', `/api/tellings/${id}/cast`, { json: { pieces: 1 } }],
  ['POST', `/api/tellings/${id}/answers`, { json: { id: crypto.randomUUID(), consent: CONSENT } }],
  ['DELETE', `/api/tellings/${id}`],
];

/** Everything that can be asked about one uploaded book. */
const bookAddresses = (id: string): [string, string, object?][] => [
  ['GET', `/api/books/${id}`],
  ['GET', `/api/books/${id}/chapters/1`],
  ['PUT', `/api/books/${id}/chapters/1`, { json: TEXT[0] }],
  ['POST', `/api/books/${id}/sections/101/hi`],
  [
    'POST',
    `/api/books/${id}/sections/101/word`,
    { json: { block: 1, sentence: 0, word: 'coat', lang: 'hi' } },
  ],
  ['DELETE', `/api/books/${id}`],
  ['PUT', `/api/admin/books/${id}`, { json: { state: 'approved' } }],
];

async function expectNothing(browser: Browser, id: string, asked = addresses) {
  for (const [method, path, extra] of asked(id))
    expect(`${method} ${path} ${await browser.status(method, path, extra)}`).toBe(`${method} ${path} 404`);
}

const feedIds = async (browser: Browser) => (await browser.read<Feed>('/api/feed')).ids;

describe('a stranger', () => {
  it.each([
    ['a telling nobody has shared', { audience: 'me' }],
    ['a family telling', { audience: 'family' }],
    ['a post that waits for the owner', { audience: 'everyone', review: 'held' }],
    ['a post that the owner has hidden', { audience: 'everyone', review: 'removed' }],
  ] as const)('gets "not found" for everything about %s', async (_, kind) => {
    const teller = await person('मीरा');
    const id = await told(teller, { ...kind, thing });
    await expectNothing(new Browser(), id);
    await expectNothing(await person('कोई और'), id);
    expect(await feedIds(new Browser())).not.toContain(id);
    expect(await new Browser().status('GET', `/api/people/${teller.id}`)).toBe(404);
    expect(await (await person()).status('PUT', `/api/people/${teller.id}/follow`)).toBe(404);
    expect(await teller.status('GET', `/api/media/${id}/voice`)).toBe(200);
  });

  it('gets the same page for a family telling as for one that never was', async () => {
    const page = async (id: string) => (await new Browser().send('GET', `/t/${id}`)).text();
    const teller = await person('मीरा');
    const plain = await page('no-such-telling');
    expect(plain).toContain('<title>Bolbo</title>');
    expect(await page(await told(teller, { audience: 'family' }))).toBe(plain);
    expect(await page(await told(teller, { audience: 'everyone', review: 'held' }))).toBe(plain);
  });

  it('gets no family answers with a public telling', async () => {
    const teller = await person('मीरा');
    const uncle = await person('चाचा');
    const id = await told(teller, { audience: 'everyone' });
    const answer = await told(uncle, { audience: 'family', answers: { id, teller } });
    const { film } = await new Browser().read<FamilyVideo>(`/api/tellings/${id}/answers`);
    expect(film.map((telling) => telling.id)).toEqual([id]);
    await expectNothing(new Browser(), answer);
  });
});

describe('an uploaded book', () => {
  it('is there for its owner alone, whoever has told, seen or approved it', async () => {
    const [owner, uncle, viewer] = [await person('मीरा'), await person('चाचा'), await person()];
    const book = await upload(owner);
    await prepare(book, 101);
    const family = await tell(owner, book, 101);
    await share(owner, family, 'family');
    await joinFamily(owner, uncle);
    const post = await tell(owner, book, 102);
    await share(owner, post);
    await expectNothing(viewer, post);
    await expectNothing(uncle, post);

    const strangers = [new Browser(), viewer, uncle];
    for (const browser of strangers) await expectNothing(browser, book, bookAddresses);
    const headers = { 'x-admin-key': 'test-admin' };
    await owner.send('PUT', `/api/admin/books/${book}`, { headers, json: { state: 'approved' } });
    expect(await viewer.status('GET', `/api/tellings/${post}`)).toBe(200);
    for (const browser of strangers) await expectNothing(browser, book, bookAddresses);

    expect(await new Browser().status('GET', '/api/books')).toBe(404);
    expect(await new Browser().status('POST', '/api/books', { json: NEW_BOOK })).toBe(404);
    expect(await uncle.read('/api/books')).toEqual([]);
    expect(await owner.status('GET', `/api/books/${book}/chapters/1`)).toBe(200);
  });

  it('is not even there for its owner once it is deleted', async () => {
    const owner = await person();
    const book = await upload(owner);
    await owner.send('DELETE', `/api/books/${book}`);
    await expectNothing(owner, book, bookAddresses);
  });

  it('can only be looked into by the owner of Bolbo with the key', async () => {
    await upload(await person());
    const reply = await new Browser().send('GET', '/api/admin');
    expect([reply.status, await reply.json()]).toEqual([404, { error: 'gone' }]);
  });
});

it('writes a name into a shared page as text', async () => {
  const teller = await person('"><b>मीरा</b>');
  const page = await new Browser().send('GET', `/t/${await told(teller, { audience: 'everyone' })}`);
  const seen = { b: 0, title: '', preview: '' };
  const keep = (what: 'title' | 'preview', text: string | null) => {
    seen[what] += text;
  };
  await new HTMLRewriter()
    .on('b', { element: () => void seen.b++ })
    .on('title', { text: (chunk) => keep('title', chunk.text) })
    .on('meta[property="og:title"]', { element: (tag) => keep('preview', tag.getAttribute('content')) })
    .transform(page)
    .text();
  expect(seen.b).toBe(0);
  expect(seen.title).toContain('"&gt;&lt;b&gt;मीरा&lt;/b&gt; की आवाज़ में');
  expect(seen.preview).toContain('मीरा</b> की आवाज़ में · Bade Bhai Sahab, Part 1');
});

describe('a family', () => {
  it('sees and hears what was shared with it, and the answers', async () => {
    const [teller, uncle, aunt] = await Promise.all([person('मीरा'), person('चाचा'), person('बुआ')]);
    const id = await told(teller, { audience: 'family', at: 1 });
    const second = await told(aunt, { audience: 'family', answers: { id, teller }, at: 3 });
    const first = await told(uncle, { audience: 'family', answers: { id, teller }, at: 2 });
    const unfinished = await told(await person(), { finished: false, answers: { id, teller } });
    await told(teller, { audience: 'everyone' });
    expect(await joinFamily(teller, uncle)).toEqual({ teller: { id: teller.id, name: 'मीरा' }, ids: [id] });
    const { film } = await uncle.read<FamilyVideo>(`/api/tellings/${id}/answers`);
    expect(film.map((telling) => [telling.id, telling.by])).toEqual([
      [id, 'मीरा'],
      [first, 'चाचा'],
      [second, 'बुआ'],
    ]);
    expect(await uncle.status('GET', `/api/media/${second}/voice`)).toBe(200);
    expect(await uncle.status('GET', `/api/tellings/${unfinished}`)).toBe(404);
  });

  it('is shut out by a new link', async () => {
    const [teller, uncle] = await Promise.all([person('मीरा'), person('चाचा')]);
    const id = await told(teller, { audience: 'family', thing });
    const theirs = await told(uncle, { answers: { id, teller } });
    await joinFamily(teller, uncle);
    expect(await uncle.status('GET', `/api/tellings/${id}`)).toBe(200);
    const link = async (fresh: boolean) =>
      (await (await teller.send('POST', '/api/family/link', { json: { fresh } })).json<{ token: string }>())
        .token;
    const old = await link(false);
    expect(await link(false)).toBe(old);
    expect(await link(true)).not.toBe(old);

    await expectNothing(uncle, id);
    expect(await uncle.status('POST', '/api/family/open', { json: { token: old } })).toBe(404);
    // Their own voice stays theirs, but it no longer reaches the family.
    expect(await uncle.status('GET', `/api/tellings/${theirs}`)).toBe(200);
    expect(await uncle.status('PATCH', `/api/tellings/${theirs}`, toFamily)).toBe(404);
  });

  it('is not joined by its own teller, who may still open the link', async () => {
    const teller = await person('मीरा');
    const id = await told(teller, { audience: 'family' });
    expect(await joinFamily(teller, teller)).toMatchObject({ ids: [id] });
    const members = await env.DB.prepare('SELECT count(*) AS n FROM members WHERE teller_id=?1')
      .bind(teller.id)
      .first<number>('n');
    expect(members).toBe(0);
  });

  it('can never be made public', async () => {
    const [teller, uncle] = await Promise.all([person('मीरा'), person('चाचा')]);
    const id = await told(teller, { audience: 'family' });
    await joinFamily(teller, uncle);
    const answer = await told(uncle, { answers: { id, teller } });
    expect(await teller.status('PATCH', `/api/tellings/${id}`, everyone)).toBe(400);
    expect(await uncle.status('PATCH', `/api/tellings/${answer}`, everyone)).toBe(400);
    expect(await uncle.status('PATCH', `/api/tellings/${answer}`, toFamily)).toBe(200);
    expect(await feedIds(new Browser())).toEqual(expect.not.arrayContaining([id, answer]));
  });
});

describe('sharing', () => {
  it('needs a name first', async () => {
    const teller = await person();
    const id = await told(teller);
    expect(await teller.status('PATCH', `/api/tellings/${id}`, everyone)).toBe(400);
    await teller.send('PATCH', '/api/me', { json: { name: 'मीरा' } });
    const view = await (await teller.send('PATCH', `/api/tellings/${id}`, everyone)).json<TellingView>();
    expect(view).toMatchObject({ audience: 'everyone', review: 'passed', teller: { name: 'मीरा' } });
    expect(await feedIds(new Browser())).toContain(id);
  });

  it('keeps the name that was checked with a post', async () => {
    const teller = await person('मीरा');
    const rename = { json: { name: 'रवि' } };
    await told(teller, { audience: 'family' });
    expect(await teller.status('PATCH', '/api/me', rename)).toBe(200);
    await told(teller, { audience: 'everyone' });
    expect(await teller.status('PATCH', '/api/me', rename)).toBe(200);
    expect(await teller.status('PATCH', '/api/me', { json: { name: 'मीरा' } })).toBe(400);
  });

  it('refuses a telling that was never finished', async () => {
    const teller = await person('मीरा');
    const id = await told(teller, { finished: false });
    expect(await teller.status('PATCH', `/api/tellings/${id}`, everyone)).toBe(400);
  });
});

describe('a report', () => {
  it('hides the post, and sharing again does not bring it back', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const id = await told(teller, { audience: 'everyone' });
    expect(await viewer.status('PUT', `/api/tellings/${id}/report`)).toBe(204);
    expect(await teller.status('PATCH', `/api/tellings/${id}`, everyone)).toBe(200);
    await expectNothing(viewer, id);
    expect(await feedIds(viewer)).not.toContain(id);
    expect(await teller.status('GET', `/api/tellings/${id}`)).toBe(200);
  });

  it('hides a family telling from the family too', async () => {
    const [teller, uncle] = await Promise.all([person('मीरा'), person('चाचा')]);
    const id = await told(teller, { audience: 'family' });
    await joinFamily(teller, uncle);
    expect(await uncle.status('PUT', `/api/tellings/${id}/report`)).toBe(204);
    expect(await teller.status('PATCH', `/api/tellings/${id}`, toFamily)).toBe(200);
    await expectNothing(uncle, id);
  });

  it('leaves up what the owner has approved', async () => {
    const id = await told(await person('मीरा'), { audience: 'everyone', review: 'approved' });
    expect(await (await person()).status('PUT', `/api/tellings/${id}/report`)).toBe(204);
    expect(await new Browser().status('GET', `/api/tellings/${id}`)).toBe(200);
  });

  it('works 3 times a day for one person, and never on yourself', async () => {
    const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
    const posts = await Promise.all(Array.from({ length: 4 }, () => told(teller, { audience: 'everyone' })));
    const replies = [];
    for (const id of posts) replies.push(await viewer.status('PUT', `/api/tellings/${id}/report`));
    expect(replies).toEqual([204, 204, 204, 429]);
    expect(await new Browser().status('GET', `/api/tellings/${posts[3]}`)).toBe(200);
    expect(await teller.status('PUT', `/api/tellings/${posts[3]}/report`)).toBe(404);
  });
});

describe('Delete', () => {
  const left = async (id: string) =>
    env.DB.prepare(
      `SELECT (SELECT count(*) FROM tellings WHERE id=?1 OR reply_to=?1)
        + (SELECT count(*) FROM taps WHERE telling_id=?1) + (SELECT count(*) FROM jobs WHERE telling_id=?1) AS n`,
    )
      .bind(id)
      .first<number>('n');
  const nameOf = async (browser: Browser) => (await browser.read<Me>('/api/me')).name;

  it('leaves no row and no file, of the telling or of the answers to it', async () => {
    const [teller, uncle, viewer] = await Promise.all([person('मीरा'), person('चाचा'), person()]);
    const id = await told(teller, { audience: 'everyone', thing });
    const answer = await told(uncle, { audience: 'family', answers: { id, teller }, thing });
    await viewer.send('PUT', `/api/tellings/${id}/heart`);
    await env.DB.prepare(`INSERT INTO jobs (telling_id, step, lease) VALUES (?1,'draw',0)`).bind(id).run();
    expect(await left(id)).toBe(4);
    expect(await filesOf(answer)).toHaveLength(4);

    expect(await viewer.status('DELETE', `/api/tellings/${id}`)).toBe(404);
    expect(await teller.status('DELETE', `/api/tellings/${id}`)).toBe(204);
    expect(await left(id)).toBe(0);
    expect([...(await filesOf(id)), ...(await filesOf(answer))]).toEqual([]);
    await expectNothing(teller, id);
    await expectNothing(uncle, answer);
    expect([await nameOf(teller), await nameOf(uncle)]).toEqual(['', '']);
  });

  it('keeps the name while there is another telling', async () => {
    const teller = await person('मीरा');
    const [first, second] = [await told(teller), await told(teller)];
    await teller.send('DELETE', `/api/tellings/${first}`);
    expect(await nameOf(teller)).toBe('मीरा');
    await teller.send('DELETE', `/api/tellings/${second}`);
    expect(await nameOf(teller)).toBe('');
  });

  it('works on an answer for the teller and for whoever gave it, and for nobody else', async () => {
    const [teller, uncle, aunt] = await Promise.all([person('मीरा'), person('चाचा'), person('बुआ')]);
    const id = await told(teller, { audience: 'family' });
    await joinFamily(teller, aunt);
    const answer = () => told(uncle, { audience: 'family', answers: { id, teller } });
    const first = await answer();
    expect(await aunt.status('DELETE', `/api/tellings/${first}`)).toBe(404);
    expect(await teller.status('DELETE', `/api/tellings/${first}`)).toBe(204);
    expect(await uncle.status('DELETE', `/api/tellings/${await answer()}`)).toBe(204);
    expect(await teller.status('GET', `/api/tellings/${id}`)).toBe(200);
  });
});

it('cleans up every hour what was never shared, and files without a telling', async () => {
  const teller = await person('मीरा');
  const old = Date.now() - 8 * DAY;
  const [never, unfinished, shared, fresh] = await Promise.all([
    told(teller, { at: old }),
    told(teller, { at: old, finished: false }),
    told(teller, { at: old, audience: 'family' }),
    told(teller),
  ]);
  await env.MEDIA.put('t/deleted-while-drawing/picture', VOICE);
  await worker.scheduled({ cron: '', scheduledTime: Date.now(), noRetry() {} }, env);
  expect(await filesOf(never)).toEqual([]);
  expect(await filesOf('deleted-while-drawing')).toEqual([]);
  const statuses = [never, unfinished, shared, fresh].map((id) =>
    teller.status('GET', `/api/media/${id}/voice`),
  );
  expect(await Promise.all(statuses)).toEqual([404, 404, 200, 200]);
});

it('never gives away the cookie or the family token', async () => {
  const teller = await person('मीरा');
  const { token } = await (await teller.send('POST', '/api/family/link', { json: { fresh: false } })).json<{
    token: string;
  }>();
  expect(token).toMatch(/^[0-9a-f]{32}$/);
  const id = await told(teller, { audience: 'everyone' });
  const cookie = teller.cookie.split('=')[1] ?? '';
  const seen = await Promise.all(
    ['/api/me', '/api/feed', `/api/tellings/${id}`, `/api/people/${teller.id}`].map(async (path) =>
      (await teller.send('GET', path)).text(),
    ),
  );
  expect(seen.join()).not.toContain(token);
  expect(seen.join()).not.toContain(cookie);
  const stored = await env.DB.prepare('SELECT * FROM people').all();
  expect(JSON.stringify(stored.results)).not.toContain(cookie);
});
