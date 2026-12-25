import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminPage } from '../../shared/admin.ts';
import type {
  FamilyVideo,
  Feed,
  Me,
  MyBook,
  NewBook,
  Refusal,
  SentBook,
  TellingView,
  TranslatedSection,
} from '../../shared/api.ts';
import type { Book, Chapter } from '../../shared/book.ts';
import { CONSENT } from '../../shared/consent.ts';
import type { Stage } from '../../shared/story.ts';
import { BOOK_WORDS, BOOKS_EACH, isUpload } from '../../shared/upload.ts';
import { readJson, saveBookFile } from '../../worker/files.ts';
import worker from '../../worker/index.ts';
import { trouble } from '../../worker/paid/fake.ts';
import { PRICE } from '../../worker/paid/index.ts';
import { CUE, NEW_BOOK, newId, prepare, sendChapter, share, start, TEXT, tell, upload } from './an-upload.ts';
import { Browser, joinFamily, person } from './helpers.ts';

const HOUR = 3600_000;
const DAY = 24 * HOUR;

beforeEach(async () => {
  await env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1').run();
});
afterEach(() => {
  trouble.clear();
  vi.useRealTimers();
});

const why = async (reply: Response) => [reply.status, (await reply.json<{ error: Refusal }>()).error];
const booksOf = (owner: Browser) => owner.read<MyBook[]>('/api/books');
const filesOf = async (book: string) =>
  (await env.MEDIA.list({ prefix: `b/${book}/` })).objects.map(({ key }) => key);
const rowOf = (book: string) => env.DB.prepare('SELECT * FROM books WHERE id=?1').bind(book).first();
const spent = (pot: string) =>
  env.DB.prepare('SELECT total_used AS n FROM pots WHERE id=?1').bind(pot).first<number>('n');
const cleanUp = () => worker.scheduled({ cron: '', scheduledTime: Date.now(), noRetry() {} }, env);

const headers = { 'x-admin-key': 'test-admin' };
const look = async () => (await new Browser().send('GET', '/api/admin', { headers })).json<AdminPage>();
const decide = (book: string, state: string) =>
  new Browser().status('PUT', `/api/admin/books/${book}`, { headers, json: { state } });
const decidePost = (id: string, review: string) =>
  new Browser().status('PUT', `/api/admin/tellings/${id}`, { headers, json: { review } });

describe('an upload', () => {
  it('is a book like those on the shelf, once its chapters are there', async () => {
    const owner = await person();
    const { has, ...begun } = await (await start(owner)).json<SentBook>();
    expect(has).toEqual([]);
    expect(begun).toMatchObject({ title: 'The Fox’s Coat', author: 'Nobody', words: 605, state: 'sending' });
    expect(isUpload(begun.id)).toBe(true);
    await sendChapter(owner, begun.id, 2);
    expect(await owner.status('GET', `/api/books/${begun.id}/chapters/1`)).toBe(404);
    expect((await booksOf(owner))[0]?.state).toBe('sending');
    await sendChapter(owner, begun.id, 1);
    expect(await booksOf(owner)).toEqual([{ ...begun, state: 'waiting' }]);

    const book = await owner.read<Book>(`/api/books/${begun.id}`);
    expect(book).toMatchObject({
      id: begun.id,
      title: { hi: 'The Fox’s Coat', en: 'The Fox’s Coat' },
      lang: 'en',
      chapters: NEW_BOOK.chapters,
    });
    expect(book.sections).toEqual(NEW_BOOK.sections.map((section) => ({ ...section, tellable: false })));
    expect(await owner.read<Chapter>(`/api/books/${begun.id}/chapters/1`)).toEqual(TEXT[0]);
    await prepare(begun.id, 102);
    const { sections } = await owner.read<Book>(`/api/books/${begun.id}`);
    expect(sections.filter(({ tellable }) => tellable).map(({ n }) => n)).toEqual([102]);
  });

  it('keeps what a book holds out of the database', async () => {
    const id = await upload(await person());
    const { results } = await env.DB.prepare('SELECT * FROM books WHERE id=?1').bind(id).all();
    expect(JSON.stringify(results)).not.toMatch(/hedgehog|tailor|The Hole/);
  });

  it.each<[what: string, change: Partial<NewBook> | Record<string, unknown>]>([
    ['the name of a book on the shelf', { id: 'alice' }],
    ['a path for an id', { id: `u_${'0'.repeat(30)}/.` }],
    ['no title', { title: ' ' }],
    ['a title that turns the page backwards', { title: 'Fox\u202e' }],
    ['a title with a line break', { title: 'The\nFox' }],
    ['a very long title', { title: 'x'.repeat(201) }],
    ['half a letter', { author: '\ud800' }],
    ['no language', { lang: '' }],
    ['a language with a path in it', { lang: '../hi' }],
    ['no chapters', { chapters: [], sections: [] }],
    ['a chapter without words', { chapters: [{ title: '', words: 0 }] }],
    ['too many words', { chapters: [{ title: '', words: BOOK_WORDS }, NEW_BOOK.chapters[1]] }],
    ['no sections', { sections: [] }],
    ['a chapter without a section', { sections: NEW_BOOK.sections.slice(0, 2) }],
    ['a section too many', { sections: [...NEW_BOOK.sections, { n: 301, from: [0, 0], words: 1 }] }],
    [
      'a number left out',
      { sections: NEW_BOOK.sections.map((one) => (one.n === 102 ? { ...one, n: 103 } : one)) },
    ],
    ['sections that go back', { sections: NEW_BOOK.sections.map((one) => ({ ...one, from: [0, 0] })) }],
    ['a chapter that starts late', { sections: NEW_BOOK.sections.map((one) => ({ ...one, from: [6, 1] })) }],
    [
      'a hundred sections in a chapter',
      {
        chapters: NEW_BOOK.chapters.slice(0, 1),
        sections: Array.from({ length: 100 }, (_, i) => ({ n: 101 + i, from: [i, 0], words: 1 })),
      },
    ],
  ])('is refused with %s', async (_, change) => {
    const owner = await person();
    const reply = await owner.send('POST', '/api/books', { json: { ...NEW_BOOK, ...change } });
    expect(await why(reply)).toEqual([400, 'bad']);
    expect(await booksOf(owner)).toEqual([]);
  });

  const block = { k: 'p', t: 'The tailor was a hedgehog. Yes.' };
  it.each<[what: string, blocks: unknown]>([
    ['nothing', []],
    ['an unknown kind of block', [{ ...block, k: 'script' }]],
    ['a kind that only we use', [{ ...block, k: 'last' }]],
    ['a picture of ours', [{ ...block, art: 'elder' }]],
    ['something that nobody knows', [{ ...block, html: '<b>' }]],
    ['a line break in a paragraph', [{ ...block, t: 'The tailor\nwas' }]],
    ['a control character', [{ ...block, t: 'The tailor\u0007' }]],
    ['letters that are not in NFC', [{ ...block, t: 'cafe\u0301' }]],
    ['half a letter', [{ ...block, t: 'The tailor \ud83e' }]],
    ['a paragraph without words', [{ ...block, t: '' }]],
    ['words in a pause', [{ k: 'gap', t: '* * *' }]],
    ['a very long block', [{ ...block, t: 'word '.repeat(4001) }]],
    ['a sentence that starts late', [{ ...block, s: [1] }]],
    ['no sentence at all', [{ ...block, s: [] }]],
    ['sentences that go back', [{ ...block, s: [0, 27, 4] }]],
    ['two sentences in one place', [{ ...block, s: [0, 27, 27] }]],
    ['a sentence after the end', [{ ...block, s: [0, 31] }]],
    ['a sentence that starts between two letters', [{ ...block, s: [0, 1.5] }]],
    ['a sentence that cuts a letter in two', [{ ...block, t: 'A 🦊.', s: [0, 3] }]],
    ['italics after the end', [{ ...block, em: [[0, 99]] }]],
    ['italics that go back', [{ ...block, em: [[5, 2]] }]],
    ['a note with a control character', [{ ...block, notes: [['1', 'a\u0000']] }]],
    ['far more words than it said', [{ ...block, t: 'word '.repeat(80).trim() }]],
  ])('gets no chapter with %s', async (_, blocks) => {
    const owner = await person();
    const { id } = await (await start(owner)).json<MyBook>();
    expect(await sendChapter(owner, id, 2, { blocks })).toBe(400);
    expect(await sendChapter(owner, id, 2, { blocks: [block] })).toBe(204);
  });

  it('gets no chapter where a section would start nowhere', async () => {
    const owner = await person();
    const { id } = await (await start(owner)).json<MyBook>();
    // Section 102 starts at the second sentence of block 6.
    expect(await sendChapter(owner, id, 1, { blocks: TEXT[0]?.blocks.slice(0, 6) })).toBe(400);
    const oneSentence = TEXT[0]?.blocks.map(({ s, ...rest }) => rest);
    expect(await sendChapter(owner, id, 1, { blocks: oneSentence })).toBe(400);
  });

  it('never changes a chapter that is there, because its sections may have been told', async () => {
    const owner = await person();
    const id = await upload(owner);
    const other = { blocks: [{ k: 'p', t: 'Something else.' }] };
    expect(await sendChapter(owner, id, 2, other)).toBe(204);
    expect(await owner.read(`/api/books/${id}/chapters/2`)).toEqual(TEXT[1]);
    for (const n of [0, 3, -1, 1.5, 'first'])
      expect(await owner.status('PUT', `/api/books/${id}/chapters/${n}`, { json: other })).toBe(404);
  });

  it('has at most 9 MB of text, also when its chapters come at the same time', async () => {
    const owner = await person();
    const chapters = Array.from({ length: 11 }, () => ({ title: '', words: 100 }));
    const sections = chapters.map((_, i) => ({ n: 100 * i + 101, from: [0, 0], words: 100 }));
    const { id } = await (await start(owner, { chapters, sections } as Partial<NewBook>)).json<MyBook>();
    const long = { blocks: Array.from({ length: 48 }, () => ({ k: 'p', t: 'a'.repeat(20_000) })) };
    const replies = await Promise.all(chapters.map((_, i) => sendChapter(owner, id, i + 1, long)));
    expect(replies).toContain(400);
    expect(await filesOf(id)).toEqual([]);
    expect(await booksOf(owner)).toEqual([]);
  });

  it('takes at most 1 MB for a chapter', async () => {
    const owner = await person();
    const { id } = await (await start(owner)).json<MyBook>();
    const blocks = Array.from({ length: 60 }, () => ({ k: 'p', t: 'x'.repeat(18_000) }));
    expect(await sendChapter(owner, id, 1, { blocks })).toBe(400);
  });
});

describe('how many there are', () => {
  it('is 3 for each person, until they delete one', async () => {
    const owner = await person();
    const ids = [];
    for (let i = 0; i < BOOKS_EACH; i++) ids.push(await upload(owner));
    expect(await why(await start(owner))).toEqual([429, 'books']);
    // It has room for those that are there.
    expect((await start(owner, { id: ids[1] })).status).toBe(200);
    expect(await owner.status('DELETE', `/api/books/${ids[0]}`)).toBe(204);
    expect((await start(owner)).status).toBe(200);
    expect(await booksOf(owner)).toHaveLength(BOOKS_EACH);
  });

  it('counts one that was left halfway, which goes on where it stopped', async () => {
    const owner = await person();
    const begun = await (await start(owner)).json<SentBook>();
    const { id, has } = begun;
    expect(has).toEqual([]);
    await sendChapter(owner, id, 2);
    await upload(owner);
    // Another list for the same book changes nothing: its sections may have been told.
    const again = await start(owner, { id, title: 'Another title', chapters: NEW_BOOK.chapters });
    expect(await again.json()).toEqual({ ...begun, has: [2] });
    await sendChapter(owner, id, 1);
    expect(await booksOf(owner)).toMatchObject([{ state: 'waiting' }, { id, state: 'waiting' }]);
    expect((await owner.read<Book>(`/api/books/${id}`)).title.en).toBe(NEW_BOOK.title);
  });

  it('has nobody else’s, and none that was deleted while there are videos of it', async () => {
    const [owner, other] = [await person('मीरा'), await person()];
    const id = await upload(owner);
    expect(await why(await start(other, { id }))).toEqual([404, 'gone']);
    expect(await sendChapter(other, id, 1)).toBe(404);
    await tell(owner, id, 101);
    await owner.send('DELETE', `/api/books/${id}`);
    for (const browser of [owner, other])
      expect(await why(await start(browser, { id }))).toEqual([404, 'gone']);
    expect(await rowOf(id)).toMatchObject({ gone: 1, person_id: owner.id });
  });

  it('is 10 a minute for one network', async () => {
    const owner = await person();
    const id = newId();
    const statuses = [];
    for (let i = 0; i < 12; i++) statuses.push((await start(owner, { id })).status);
    expect(statuses).toEqual([...Array(10).fill(200), 429, 429]);
  });

  it('is 300 in all', async () => {
    const owner = await person();
    await env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<300)
       INSERT INTO books (id, person_id, title, author, lang, words, state, created_at)
       SELECT 'full-'||i, ?1, 'A book', '', 'en', 1, 'waiting', ?2 FROM n`,
    )
      .bind(owner.id, Date.now())
      .run();
    expect(await why(await start(await person()))).toEqual([429, 'full']);
    await env.DB.prepare(`DELETE FROM books WHERE id LIKE 'full-%'`).run();
  });
});

describe('reading one in another language', () => {
  const translate = (reader: Browser, id: string) => reader.send('POST', `/api/books/${id}/sections/201/hi`);
  const WORD = { json: { block: 0, sentence: 0, word: 'tailor', lang: 'hi' } };

  it('is paid from the pot for uploads', async () => {
    const owner = await person();
    const id = await upload(owner);
    const { blocks, left } = await (await translate(owner, id)).json<TranslatedSection>();
    expect([blocks.flat().length, left]).toEqual([1, []]);
    expect(await owner.status('POST', `/api/books/${id}/sections/201/word`, WORD)).toBe(200);
    expect(await spent('sarvam:uploads')).toBe(PRICE.translate.most + PRICE.explain.most);
    expect(await spent('sarvam:translation')).toBe(0);
  });

  it('costs what it is long, also when there are no spaces in it', async () => {
    const owner = await person();
    const { id } = await (await start(owner)).json<MyBook>();
    const long = ['fox', 'coat', 'tailor'].map((word) => `${word.repeat(3600 / word.length)}.`);
    const blocks = [...long, 'a'.repeat(20_000)].map((t) => ({ k: 'p', t }));
    await sendChapter(owner, id, 1);
    await sendChapter(owner, id, 2, { blocks });
    const translated = await (await translate(owner, id)).json<TranslatedSection>();
    expect(await spent('sarvam:uploads')).toBe(3 * PRICE.translate.most);
    // Nobody wrote the last one, so it isn't missing either.
    expect([translated.blocks[3], translated.left]).toEqual([['a'.repeat(20_000)], []]);
  });

  it('is paid from the pot of the judges for a judge, while there is something in it', async () => {
    const judge = new Browser();
    judge.id = (await (await judge.send('POST', '/api/me', { json: { judge: 'test-judge' } })).json<Me>()).id;
    await translate(judge, await upload(judge));
    expect([await spent('sarvam:judge'), await spent('sarvam:uploads')]).toEqual([PRICE.translate.most, 0]);
    await env.DB.prepare(`UPDATE pots SET total_used=total_cap WHERE id='sarvam:judge'`).run();
    await translate(judge, await upload(judge));
    expect(await spent('sarvam:uploads')).toBe(PRICE.translate.most);
  });
});

describe('a telling of an uploaded book', () => {
  const viewOf = (browser: Browser, id: string) => browser.read<TellingView>(`/api/tellings/${id}`);
  const seen = (id: string) => new Browser().status('GET', `/api/tellings/${id}`);

  it('can only be started by its owner, and only where a section has been prepared', async () => {
    const owner = await person();
    const book = await upload(owner);
    const begin = (browser: Browser, story = book) =>
      browser.status('POST', '/api/tellings', {
        json: { id: crypto.randomUUID(), story, part: 101, consent: CONSENT },
      });
    expect(await begin(owner)).toBe(400);
    await prepare(book, 101);
    expect(await begin(await person())).toBe(400);
    expect(await begin(owner, `u_${'0'.repeat(32)}`)).toBe(400);
    expect(await begin(owner)).toBe(204);
  });

  it('is for the family at once, and for everyone when the book is approved', async () => {
    const [owner, uncle] = [await person('मीरा'), await person('चाचा')];
    const book = await upload(owner);
    const [family, first, second] = [
      await tell(owner, book, 101),
      await tell(owner, book, 101),
      await tell(owner, book, 102),
    ];
    await share(owner, family, 'family');
    await joinFamily(owner, uncle);
    expect(await viewOf(uncle, family)).toMatchObject({ review: 'passed', book: { opens: false } });

    for (const id of [first, second])
      expect(await (await share(owner, id)).json()).toMatchObject({ audience: 'everyone', review: 'held' });
    expect([await seen(first), await seen(second)]).toEqual([404, 404]);
    const { books, posts } = await look();
    expect(books[0]).toMatchObject({
      id: book,
      title: 'The Fox’s Coat',
      author: 'Nobody',
      words: 605,
      state: 'waiting',
      name: 'मीरा',
      videos: 2,
    });
    expect(books[0]?.start).toMatch(/^The Fox’s Coat\nA fox had a coat with a hole in it\./);
    expect(posts.map(({ id }) => id)).not.toContain(first);

    expect(await decide(book, 'approved')).toBe(204);
    expect([await seen(first), await seen(second), await seen(family)]).toEqual([200, 200, 404]);
    expect((await booksOf(owner))[0]?.state).toBe('approved');
    // One that is shared from now on needs no more waiting.
    const third = await tell(owner, book, 102);
    expect(await (await share(owner, third)).json()).toMatchObject({ review: 'passed' });

    // The owner of Bolbo has looked again.
    expect(await decide(book, 'refused')).toBe(204);
    expect([await seen(first), await seen(third)]).toEqual([404, 404]);
    expect((await viewOf(uncle, family)).audience).toBe('family');
    expect(await owner.status('GET', `/api/books/${book}/chapters/1`)).toBe(200);
    expect((await look()).books.find(({ id }) => id === book)?.videos).toBe(3);
    await decide(book, 'approved');
    expect([await seen(first), await seen(third)]).toEqual([200, 200]);
  });

  it('shows others the title, the question and the stage, and never a line of the book', async () => {
    const owner = await person('मीरा');
    const book = await upload(owner);
    const stage: Stage = { scenes: { hole: [] }, answer: [], hint: 'coat', art: {} };
    await saveBookFile(env.MEDIA, book, 'stage-101', stage);
    const [first, second] = [await tell(owner, book, 101), await tell(owner, book, 102)];
    await decide(book, 'approved');
    for (const id of [first, second]) await share(owner, id);

    const viewer = await person();
    const view = await viewOf(viewer, first);
    const { title, author } = NEW_BOOK;
    expect(view.book).toEqual({ title, author, question: CUE.question, stage, opens: false });
    expect(view.next).toBe(second);
    expect((await viewOf(owner, first)).book?.opens).toBe(true);
    const everything = await Promise.all(
      [`/api/tellings/${first}`, '/api/feed', `/api/people/${owner.id}`, `/t/${first}`].map(async (path) =>
        (await viewer.send('GET', path)).text(),
      ),
    );
    expect(everything.join()).not.toMatch(/tailor|hedgehog|The last line|There was a fox|finds a hole/);
    expect(everything[3]).toContain('<title>The Fox’s Coat: मीरा की आवाज़ में</title>');
    expect((await viewer.read<Feed>('/api/feed')).ids).toContain(first);

    // The videos stay when the book is deleted.
    expect(await owner.status('DELETE', `/api/books/${book}`)).toBe(204);
    expect((await viewOf(viewer, first)).book).toEqual(view.book);
    expect(await viewOf(owner, first)).toMatchObject({ next: second, book: { title, opens: false } });
    expect((await owner.read<Me>('/api/me')).tellings[0]).toMatchObject({ story: book, title });
    expect(await filesOf(book)).toEqual([]);
  });

  it('waits for its own check too, which also reads the title and the question', async () => {
    const owner = await person('मीरा');
    const book = await upload(owner, { title: 'An obscene coat' });
    const id = await tell(owner, book, 101);
    await share(owner, id);
    await decide(book, 'approved');
    expect(await seen(id)).toBe(404);
    const waiting = (await look()).posts.find((post) => post.id === id);
    expect(waiting).toMatchObject({ review: 'held', story: 'An obscene coat' });
    await decidePost(id, 'approved');
    expect(await seen(id)).toBe(200);
  });

  it('is not shown before its book is, even when the owner of Bolbo approves it', async () => {
    const owner = await person('मीरा');
    const book = await upload(owner);
    const id = await tell(owner, book, 101);
    trouble.set('prism', 'refused');
    await share(owner, id);
    expect(await decidePost(id, 'approved')).toBe(204);
    expect(await seen(id)).toBe(404);
    await decide(book, 'approved');
    expect(await seen(id)).toBe(200);
  });

  it('is decided about by itself once its book is deleted', async () => {
    const owner = await person('मीरा');
    const book = await upload(owner);
    const id = await tell(owner, book, 101);
    await share(owner, id);
    expect((await look()).posts.map((post) => post.id)).not.toContain(id);
    await owner.send('DELETE', `/api/books/${book}`);
    expect(await seen(id)).toBe(404);
    expect((await look()).posts.find((post) => post.id === id)).toMatchObject({ review: 'held' });
    await decidePost(id, 'approved');
    expect(await seen(id)).toBe(200);
  });

  it('stays hidden when the owner of Bolbo has hidden it, or someone reported it', async () => {
    const [owner, viewer] = [await person('मीरा'), await person()];
    const book = await upload(owner);
    const [hidden, reported] = [await tell(owner, book, 101), await tell(owner, book, 102)];
    for (const id of [hidden, reported]) await share(owner, id);
    await decidePost(hidden, 'removed');
    await decide(book, 'approved');
    await viewer.send('PUT', `/api/tellings/${reported}/report`);
    await decide(book, 'refused');
    await decide(book, 'approved');
    expect([await seen(hidden), await seen(reported)]).toEqual([404, 404]);
  });

  it('is answered by the family, until the book is deleted', async () => {
    const [owner, uncle, aunt] = [await person('मीरा'), await person('चाचा'), await person('बुआ')];
    const book = await upload(owner);
    const id = await tell(owner, book, 101);
    await share(owner, id, 'family');
    await joinFamily(owner, uncle);
    await joinFamily(owner, aunt);
    const answer = (relative: Browser) =>
      relative.status('POST', `/api/tellings/${id}/answers`, {
        json: { id: crypto.randomUUID(), consent: CONSENT },
      });
    expect(await answer(uncle)).toBe(204);
    const { book: seen } = await uncle.read<FamilyVideo>(`/api/tellings/${id}/answers`);
    expect(seen).toEqual({ title: NEW_BOOK.title, author: NEW_BOOK.author, question: CUE.question });
    await owner.send('DELETE', `/api/books/${book}`);
    expect(await answer(aunt)).toBe(404);
    expect(await viewOf(aunt, id)).toMatchObject({ book: { question: CUE.question } });
  });

  it('is only decided about when every chapter has arrived', async () => {
    const owner = await person();
    const { id } = await (await start(owner)).json<MyBook>();
    expect(await decide(id, 'approved')).toBe(404);
    expect(await decide('bade-bhai-sahab', 'refused')).toBe(404);
    expect((await look()).books.map((book) => book.id)).not.toContain(id);
  });
});

describe('Delete', () => {
  it('removes the text at once, and the title when no video is left', async () => {
    const owner = await person('मीरा');
    const book = await upload(owner);
    const id = await tell(owner, book, 101);
    await owner.send('POST', `/api/books/${book}/sections/201/hi`);
    expect(await filesOf(book)).toHaveLength(5);
    expect(await owner.status('DELETE', `/api/books/${book}`)).toBe(204);
    expect(await filesOf(book)).toEqual([]);
    expect(await booksOf(owner)).toEqual([]);
    expect(await owner.status('DELETE', `/api/books/${book}`)).toBe(404);
    const jobs = await env.DB.prepare('SELECT count(*) AS n FROM book_jobs WHERE book_id=?1')
      .bind(book)
      .first('n');
    expect(jobs).toBe(0);

    expect(await rowOf(book)).toMatchObject({ gone: 1, title: 'The Fox’s Coat' });
    await owner.send('DELETE', `/api/tellings/${id}`);
    await cleanUp();
    expect(await rowOf(book)).toBeNull();
  });

  it('of everything takes the tellings, the answers to them and the books', async () => {
    const [owner, uncle] = [await person('मीरा'), await person('चाचा')];
    const book = await upload(owner);
    const id = await tell(owner, book, 101);
    await share(owner, id, 'family');
    await joinFamily(owner, uncle);
    const theirs = await tell(uncle, await upload(uncle), 101);
    const answer = crypto.randomUUID();
    await uncle.send('POST', `/api/tellings/${id}/answers`, { json: { id: answer, consent: CONSENT } });

    expect(await new Browser().status('DELETE', '/api/me')).toBe(404);
    expect(await owner.status('DELETE', '/api/me')).toBe(204);
    expect(await owner.read<Me>('/api/me')).toMatchObject({ name: '', tellings: [] });
    expect([await booksOf(owner), await filesOf(book), await rowOf(book)]).toEqual([[], [], null]);
    const left = await env.DB.prepare('SELECT id FROM tellings WHERE person_id IN (?1,?2)')
      .bind(owner.id, uncle.id)
      .all();
    expect(left.results).toEqual([{ id: theirs }]);
    expect(await readJson(env.MEDIA, id, 'telling')).toBeNull();
    expect(await booksOf(uncle)).toHaveLength(1);
    // Again, when there is nothing left.
    expect(await owner.status('DELETE', '/api/me')).toBe(204);
  });
});

describe('the hourly clean-up', () => {
  it('removes what never arrived, what nobody can open any more, and files of a deleted book', async () => {
    const [owner, lost, away] = [await person(), await person(), await person()];
    const kept = await upload(owner);
    const { id: halfway } = await (await start(lost)).json<MyBook>();
    await sendChapter(lost, halfway, 1);
    const teller = await person('मीरा');
    const { id: told } = await (await start(teller)).json<MyBook>();
    await tell(teller, told, 101);
    const forgotten = await upload(away);
    await env.DB.prepare('UPDATE people SET created_at=?2 WHERE id=?1')
      .bind(away.id, Date.now() - 32 * DAY)
      .run();
    // A step that ended after Delete.
    const deleted = `u_${'a'.repeat(32)}`;
    await prepare(deleted, 101);
    await saveBookFile(env.MEDIA, 'made-up-book', 'word-hi-0', 'दर्ज़ी');

    await cleanUp();
    expect([await booksOf(lost), await booksOf(away)]).toEqual([[expect.anything()], []]);
    expect([await filesOf(forgotten), await filesOf(deleted)]).toEqual([[], []]);
    vi.setSystemTime(Date.now() + 25 * HOUR);
    await cleanUp();
    expect([await booksOf(lost), await filesOf(halfway)]).toEqual([[], []]);
    expect(await booksOf(owner)).toHaveLength(1);
    expect(await filesOf(kept)).toHaveLength(3);
    // The rest of this one comes when they open the app again.
    expect(await booksOf(teller)).toMatchObject([{ id: told, state: 'sending' }]);
    // What was made for everyone from a book on the shelf.
    expect(await filesOf('made-up-book')).toHaveLength(1);
  });
});
