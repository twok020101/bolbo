import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AskWord, Refusal, TranslatedSection, WordMeaning } from '../../shared/api.ts';
import { type Spot, sentencesOf } from '../../shared/book.ts';
import { confusing, forgetting, merging, trouble } from '../../worker/paid/fake.ts';
import { PRICE } from '../../worker/paid/index.ts';
import { Browser, person } from './helpers.ts';
import { BOOK, CHAPTERS } from './made-up-book.ts';

vi.mock(import('../../worker/stories.ts'), async (load) =>
  (await import('./made-up-book.ts')).withMadeUpBook(await load()),
);

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM book_jobs'),
    env.DB.prepare('UPDATE pots SET day_used=0, total_used=0, enabled=1'),
  ]);
  const { objects } = await env.MEDIA.list({ prefix: 'b/' });
  await env.MEDIA.delete(objects.map(({ key }) => key));
});
afterEach(() => {
  trouble.clear();
  confusing.clear();
  merging.clear();
  forgetting.clear();
  vi.useRealTimers();
});

const PIECE = PRICE.translate.most;
const spent = () => env.DB.prepare('SELECT sum(total_used) AS n FROM pots').first<number>('n');
const spentOnBooks = () =>
  env.DB.prepare(`SELECT total_used AS n FROM pots WHERE id='sarvam:translation'`).first<number>('n');
const leave = (paise: number) =>
  env.DB.prepare(`UPDATE pots SET total_used=total_cap-?1 WHERE id='sarvam:translation'`).bind(paise).run();
const savedFiles = async () => (await env.MEDIA.list({ prefix: 'b/' })).objects.map(({ key }) => key);

const ask = (reader: Browser, n: number | string, lang = 'hi', book = BOOK.id) =>
  reader.send('POST', `/api/books/${book}/sections/${n}/${lang}`);
const translated = async (reader: Browser, n: number, lang?: string) =>
  (await ask(reader, n, lang)).json<TranslatedSection>();
const why = async (reply: Response) => [reply.status, (await reply.json<{ error: Refusal }>()).error];

/** What a phone shows: each sentence of a reply, with the original that it stands for. */
function beside({ from, blocks }: TranslatedSection, chapter = 1): [original: string, shown: string][] {
  return blocks.flatMap((sentences, i) => {
    const block = CHAPTERS[chapter - 1]?.blocks[from[0] + i];
    const originals = block ? sentencesOf(block) : [];
    return sentences.map((shown, j): [string, string] => [originals[j + (i ? 0 : from[1])] ?? 'none', shown]);
  });
}
const HINDI = /\p{Script=Devanagari}/u;
const LATIN = /\p{Script=Latin}/u;

describe('a section in another language', () => {
  it('has a sentence for each sentence of the original, in the same place', async () => {
    const reader = await person();
    const reply = await translated(reader, 102);
    expect(reply).toMatchObject({ from: [6, 1], left: [] });
    expect(reply).not.toHaveProperty('why');
    const pairs = beside(reply);
    expect(pairs).toHaveLength(2 + 28 * 3);
    for (const [original, shown] of pairs) {
      expect(shown).toMatch(HINDI);
      expect(shown).not.toMatch(LATIN);
      // The made-up translation keeps the numbers, the marks and the length of every word.
      expect(shown.replace(/[\p{L}\p{M}]/gu, '·')).toBe(original.replace(/[\p{L}\p{M}]/gu, '·'));
    }
  });

  it('stops where the next section starts, and at the end of a chapter', async () => {
    const reader = await person();
    const first = await translated(reader, 101, 'ta');
    expect(first.from).toEqual([0, 0]);
    expect(first.blocks).toHaveLength(7);
    expect(first.blocks.at(-1)).toHaveLength(1);
    const last = await translated(reader, 201);
    expect(beside(last, 2).map(([original]) => original)).toEqual(['The tailor was a hedgehog.']);
  });

  it('keeps the lines of a verse, and leaves alone what has no words', async () => {
    const { blocks } = await translated(await person(), 101, 'ta');
    const [, , picture, verse, gap] = blocks;
    expect(picture).toEqual(['']);
    expect(verse?.join('').split('\n')).toHaveLength(4);
    expect(gap).toEqual(['* * *']);
  });

  it('keeps the number of a chapter', async () => {
    confusing.add('[1.1] I.');
    const reply = await ask(await person(), 101, 'mr', 'sherlock-holmes');
    const { blocks, left } = await reply.json<TranslatedSection>();
    expect(blocks[0]).toEqual(['I.']);
    expect(blocks[1]?.[0]).toMatch(HINDI);
    expect(left).toEqual([]);
  });

  it('is paid for once, and is there for everyone', async () => {
    const [one, two, later] = await Promise.all([person(), person(), person()]);
    const [first, second] = await Promise.all([translated(one, 102), translated(two, 102)]);
    expect(second).toEqual(first);
    // Its 28 and a half paragraphs go in three pieces.
    expect(await spentOnBooks()).toBe(3 * PIECE);
    await env.DB.prepare('UPDATE pots SET enabled=0').run();
    expect(await translated(later, 102)).toEqual(first);
    expect(await spent()).toBe(3 * PIECE);
  });

  it('is asked of the smaller model when 105B fails', async () => {
    trouble.set('sarvam-105b', 'broken');
    expect((await translated(await person(), 201)).left).toEqual([]);
    expect(await spentOnBooks()).toBe(2 * PIECE);
  });

  it('stays in the original where a piece failed twice, and only that piece is asked again', async () => {
    const reader = await person();
    confusing.add('house number 20.');
    const reply = await translated(reader, 102);
    expect(reply.why).toBe('failed');
    const untranslated = beside(reply).filter(([original, shown]) => original === shown);
    // The second of three pieces.
    expect(reply.left).toHaveLength(12);
    expect(untranslated).toHaveLength(12 * 3);
    expect(reply.left).toContain(5 + 19);
    expect(await savedFiles()).toHaveLength(2);
    expect(await spentOnBooks()).toBe((2 + 2) * PIECE);

    confusing.clear();
    const again = await translated(reader, 102);
    expect(again).toMatchObject({ left: [] });
    expect(beside(again).filter(([original, shown]) => original === shown)).toEqual([]);
    expect(await spentOnBooks()).toBe((2 + 2 + 1) * PIECE);
  });

  it('asks once more for a sentence that was left in English, and never loses its paragraph', async () => {
    const inEnglish = (reply: Awaited<ReturnType<typeof translated>>) =>
      beside(reply)
        .filter(([original, shown]) => original === shown && LATIN.test(original))
        .map(([original]) => original.trim());
    forgetting.set('She was cold!', 1);
    const reply = await translated(await person(), 101);
    expect([inEnglish(reply), reply.left]).toEqual([[], []]);
    expect(await spentOnBooks()).toBe(2 * PIECE);

    forgetting.set('She was cold!', 9);
    const stubborn = await translated(await person(), 101, 'ta');
    expect([inEnglish(stubborn), stubborn.left, stubborn.why]).toEqual([['She was cold!'], [], undefined]);
    // That answer is kept too: nobody else pays for it again.
    expect(await translated(await person(), 101, 'ta')).toEqual(stubborn);
    expect(await spentOnBooks()).toBe(4 * PIECE);
  });

  it('never shows a sentence in the place of another when 105B joins two of them', async () => {
    const reader = await person();
    merging.add('Nobody at number 20 ');
    const reply = await translated(reader, 102);
    expect([reply.left, reply.why]).toEqual([[5 + 19], 'failed']);
    const untranslated = beside(reply).filter(([original, shown]) => original === shown);
    expect(untranslated.map(([original]) => original.trim())).toEqual([
      'The fox came to house number 20.',
      '“Is the tailor in?” she asked.',
      'Nobody at number 20 said a word.',
    ]);
    // That paragraph was asked again by itself, of both models.
    expect(await spentOnBooks()).toBe((3 + 2) * PIECE);

    merging.clear();
    const again = await translated(reader, 102);
    expect(again.left).toEqual([]);
    expect(beside(again).filter(([, shown]) => !HINDI.test(shown))).toEqual([]);
    expect(await spentOnBooks()).toBe((3 + 2 + 1) * PIECE);
  });

  it('stops after 3 tries, and starts again the next day', async () => {
    const reader = await person();
    trouble.set('sarvam-105b', 'broken').set('sarvam-105b-conversations', 'refused');
    for (let i = 0; i < 5; i++) expect(await why(await ask(reader, 201))).toEqual([502, 'failed']);
    expect(await spentOnBooks()).toBe(3 * 2 * PIECE);

    trouble.clear();
    expect(await why(await ask(reader, 201))).toEqual([502, 'failed']);
    vi.setSystemTime(Date.now() + 24 * 3600_000);
    expect((await translated(reader, 201)).left).toEqual([]);
  });

  it('is refused when the money is used up, and works as soon as there is more', async () => {
    const reader = await person();
    await leave(PIECE - 1);
    // More often than a step may be tried: what was never paid for doesn't count.
    for (let i = 0; i < 5; i++) expect(await why(await ask(reader, 102))).toEqual([429, 'full']);
    expect(await savedFiles()).toEqual([]);
    await leave(PIECE);
    const { left, why: reason, blocks } = await translated(reader, 102);
    expect([left.length > 0, reason]).toEqual([true, 'full']);
    expect(blocks.flat().filter((sentence) => LATIN.test(sentence))).not.toEqual([]);
    await leave(10 * PIECE);
    expect((await translated(reader, 102)).left).toEqual([]);
  });

  it('never spends the money for tellings', async () => {
    await translated(await person(), 102);
    expect(await spent()).toBe(await spentOnBooks());
  });

  it('puts nothing of the book into the database', async () => {
    const reader = await person();
    await translated(reader, 101);
    await meaning(reader, [1, 0], 'hole');
    const { results } = await env.DB.prepare('SELECT book_id, step FROM book_jobs').all<{ step: string }>();
    expect(results).toHaveLength(2);
    for (const { step } of results) expect(step).toMatch(/^(page|word)-hi-\d-[0-9a-f]{64}:sarvam-105b$/);
  });

  it('is "gone" for what is not there, and for someone without the cookie', async () => {
    const reader = await person();
    expect(await why(await ask(new Browser(), 102))).toEqual([404, 'gone']);
    for (const [n, lang, book] of [
      [102, 'hi', 'no-such-book'],
      [102, 'hi', '__proto__'],
      [103, 'hi'],
      ['first', 'hi'],
      [102, 'fr'],
      [102, 'toString'],
      // It is written in English.
      [102, 'en'],
      // We retold this one, in Hindi and in English.
      [1, 'ta', 'kabuliwala'],
    ] as const)
      expect(await why(await ask(reader, n, lang, book))).toEqual([404, 'gone']);
    expect(await spent()).toBe(0);
  });

  it('has a limit on how often one network asks', async () => {
    const reader = await person();
    const statuses = await Promise.all(
      Array.from({ length: 40 }, async () => (await ask(reader, 201)).status),
    );
    expect(statuses.filter((status) => status === 200)).toHaveLength(30);
    expect(statuses.filter((status) => status === 429)).toHaveLength(10);
  });
});

const askWord = (reader: Browser, asked: object, n = 101) =>
  reader.send('POST', `/api/books/${BOOK.id}/sections/${n}/word`, { json: asked });
const meaning = async (
  reader: Browser,
  [block, sentence]: Spot,
  word: string,
  lang: AskWord['lang'] = 'hi',
) => (await askWord(reader, { block, sentence, word, lang })).json<WordMeaning>();

describe('what a word means', () => {
  it('is one line in the language of the page, paid for once', async () => {
    const [one, two] = await Promise.all([person(), person()]);
    const found = await meaning(one, [1, 0], 'coat');
    expect(found.meaning).toMatch(/^[\p{Script=Devanagari}]+$/u);
    // As it stands in the text, with the marks around it.
    expect(await meaning(two, [1, 0], '“Coat,”')).toEqual(found);
    expect(await spentOnBooks()).toBe(PRICE.explain.most);
    expect((await meaning(two, [1, 0], 'coat', 'en')).meaning).toMatch(/^[a-z]+$/);
  });

  it('can be asked of a translated page, for one more question', async () => {
    const reader = await person();
    const page = await translated(reader, 101);
    const sentence = page.blocks[1]?.[0] ?? '';
    const [word = ''] = sentence.match(/[\p{L}\p{M}]+/u) ?? [];
    expect(word).toMatch(HINDI);
    const paid = (await spentOnBooks()) ?? 0;
    const asked = { block: 1, sentence: 0, word, lang: 'en', page: 'hi' };
    const reply = await askWord(reader, asked);
    expect((await reply.json<WordMeaning>()).meaning).toMatch(/^[a-z]+$/);
    expect(await spentOnBooks()).toBe(paid + PRICE.explain.most);
    // It isn't in the original, nor on a page in another language.
    for (const page of [undefined, 'en', 'ta'])
      expect(await why(await askWord(reader, { ...asked, page }))).toEqual([400, 'bad']);
  });

  it('can be asked of what we retold, in the language of the page', async () => {
    const reader = await person();
    const ask = (asked: object) =>
      reader.send('POST', '/api/books/bade-bhai-sahab/sections/1/word', { json: { sentence: 0, ...asked } });
    const brother = { block: 0, word: 'भाई', lang: 'hi' };
    expect((await ask({ ...brother, page: 'hi' })).status).toBe(200);
    expect((await ask({ block: 0, word: 'brother', lang: 'hi', page: 'en' })).status).toBe(200);
    expect(await why(await ask({ ...brother, page: 'en' }))).toEqual([400, 'bad']);
    expect(await why(await ask(brother))).toEqual([404, 'gone']);
  });

  it('is only told for a word that is in that sentence', async () => {
    const reader = await person();
    const COAT = { block: 1, sentence: 0, word: 'coat', lang: 'hi' };
    for (const wrong of [
      { word: 'hedgehog' },
      { word: 'co' },
      { word: '“”' },
      { word: '' },
      { word: 'a coat' },
      { sentence: 1 },
      { sentence: 9 },
      { block: 99 },
      { block: -1 },
      { lang: 'fr' },
    ])
      expect(await why(await askWord(reader, { ...COAT, ...wrong }))).toEqual([400, 'bad']);
    // In the same block, but it belongs to the next section.
    expect(await why(await askWord(reader, { block: 6, sentence: 1, word: 'tailor', lang: 'hi' }))).toEqual([
      400,
      'bad',
    ]);
    expect((await askWord(reader, { block: 6, sentence: 1, word: 'tailor', lang: 'hi' }, 102)).status).toBe(
      200,
    );
    expect(await why(await askWord(reader, COAT, 7))).toEqual([404, 'gone']);
    expect(await why(await askWord(new Browser(), COAT))).toEqual([404, 'gone']);
    expect(await spent()).toBe(PRICE.explain.most);
  });

  it('is refused when 105B fails, or when the money is used up', async () => {
    const reader = await person();
    const coat = () => askWord(reader, { block: 1, sentence: 0, word: 'coat', lang: 'hi' });
    trouble.set('sarvam-105b', 'broken').set('sarvam-105b-conversations', 'broken');
    expect(await why(await coat())).toEqual([502, 'failed']);
    trouble.clear();
    await leave(0);
    expect(await why(await coat())).toEqual([429, 'full']);
  });
});
