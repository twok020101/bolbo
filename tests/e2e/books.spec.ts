import { expect, type Page, test } from '@playwright/test';
import { openImporter } from '../../scripts/importer.ts';
import { makeEpub } from './made-up-book.ts';

/** Enough words for a chapter. Every sentence is a little different. */
const prose = (name: string) =>
  Array.from({ length: 12 }, (_, i) => `<p>${name} walked on for day ${i}. Nobody came.</p>`).join('');

/** What a file did that it should not: ask for something from outside, or open a dialog. */
function watch(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (request) => {
    if (!/^(blob|data):/.test(request.url())) seen.push(request.url());
  });
  page.on('dialog', (dialog) => {
    seen.push(dialog.message());
    dialog.dismiss();
  });
  return seen;
}

test('a book becomes chapters with clean names, without what is not the book', async ({ page }) => {
  const open = await openImporter(page);
  const { book } = await open(
    makeEpub(
      {
        'front.xhtml': `<header class="pg-boilerplate"><p>The Project Gutenberg eBook. ${prose('A lawyer')}</p></header>
          <h1>A Test</h1><h2>by A Writer</h2><h2 id="list">Contents</h2><p>I. The Road</p><p>II. The River</p>`,
        'part.xhtml': '<h1>PART I</h1>',
        'one.xhtml': `<h2>CHAPTER I.<br/>THE ROAD TO THE SEA</h2>
          <p>She read the letter<a href="#note1"><sup>[1]</sup></a> <i>twice</i>. Then she&nbsp;sang:</p>
          <p class="poem">The road is long,<br/>    the sea is <em>wide</em>.<br/><br/>I am going.</p>
          <hr/>${prose('She')}
          <p id="note1"><a href="#top">[1]</a> From her <i>brother</i>. <a href="#top">↩</a></p>`,
        'two.xhtml': `<h2>CHAPTER II.</h2><h3>The River</h3>${prose('He')}<h3>II</h3><p>The end was near.</p>`,
        'end.xhtml': `<h2>THE FULL PROJECT GUTENBERG LICENSE</h2><p>Many words. ${prose('A lawyer')}</p>`,
      },
      {
        contents: {
          'A Test': 'front.xhtml',
          Contents: 'front.xhtml#list',
          'PART I': 'part.xhtml',
          'CHAPTER I. THE ROAD TO THE SEA': 'one.xhtml',
          'CHAPTER II. The River': 'two.xhtml',
          'THE FULL PROJECT GUTENBERG LICENSE': 'end.xhtml',
        },
      },
    ),
  );

  expect(book).toMatchObject({ title: 'A Test', author: 'A Writer', lang: 'en' });
  expect(book?.chapters.map(({ title }) => title)).toEqual(['Part I · The Road to the Sea', 'The River']);
  const [one, two] = book?.chapters ?? [];
  expect(one?.blocks.slice(0, 4)).toEqual([
    {
      k: 'p',
      t: 'She read the letter twice. Then she sang:',
      s: [0, 27],
      em: [[20, 25]],
      notes: [['[1]', 'From her brother.']],
    },
    {
      k: 'verse',
      t: 'The road is long,\nthe sea is wide.\n\nI am going.',
      s: [0, 36],
      em: [[29, 33]],
    },
    { k: 'gap', t: '' },
    { k: 'p', t: 'She walked on for day 0. Nobody came.', s: [0, 25] },
  ]);
  expect(one?.blocks).toHaveLength(15);
  expect(two?.blocks.slice(-2)).toEqual([
    { k: 'h3', t: 'II' },
    { k: 'p', t: 'The end was near.' },
  ]);
  expect(JSON.stringify(book)).not.toContain('Gutenberg');
});

test('a book without a list of contents is cut at its headings', async ({ page }) => {
  const open = await openImporter(page);
  const { book } = await open(
    makeEpub({
      'all.xhtml': ['I. Morning', 'II. Noon', 'III. Night']
        .map((name) => `<h2>${name}</h2>${prose('It')}`)
        .join(''),
    }),
  );
  expect(book?.chapters.map(({ title, words }) => [title, words])).toEqual([
    ['Morning', 96],
    ['Noon', 96],
    ['Night', 96],
  ]);
});

test('a Hindi story from scanned pages keeps its sentences whole', async ({ page }) => {
  const open = await openImporter(page);
  const story = Array.from({ length: 12 }, () => '<p>वह चला गया। कोई नहीं आया।</p>').join('');
  const { book } = await open(
    makeEpub(
      {
        'one.xhtml': `<div style="text-align:center"><b>एक कहानी</b></div>
          <p>वह घर <span class="pagenum" title="68">[६८]</span><br/>आया।फिर बूॅद-बूॅद पानी गिरा |</p>
          <div><p>( २ )</p></div>${story}`,
      },
      { title: 'एक किताब', lang: 'en' },
    ),
  );
  expect(book?.lang).toBe('hi');
  expect(book?.chapters[0]?.title).toBe('एक कहानी');
  expect(book?.chapters[0]?.blocks.slice(0, 2)).toEqual([
    { k: 'p', t: 'वह घर आया। फिर बूँद-बूँद पानी गिरा।', s: [0, 11] },
    { k: 'h3', t: '२' },
  ]);
});

test('nothing in a file runs or loads', async ({ page }) => {
  const seen = watch(page);
  const open = await openImporter(page);
  const { book } = await open(
    makeEpub({
      'one.xhtml': `<script>alert(1)</script><img src="https://example.com/x.png" onerror="alert(2)"/>
        <img src="x" onerror="alert(3)"/><iframe src="https://example.com/"></iframe><svg onload="alert(4)"/>
        <link rel="stylesheet" href="https://example.com/a.css"/>
        <p onclick="alert(5)">Seen: &lt;img src=x onerror=alert(6)&gt;</p>${prose('It')}`,
      'two.xhtml': `<p>Broken <b>tags & stray <img src="https://example.com/y.png" onerror="alert(7)">${prose('It')}`,
    }),
  );
  await page.waitForTimeout(200);
  expect(seen).toEqual([]);
  expect(book?.chapters).toHaveLength(2);
  expect(book?.chapters[0]?.blocks[0]?.t).toBe('Seen: <img src=x onerror=alert(6)>');
  expect(JSON.stringify(book)).not.toContain('alert(1)');
});

test('says why it refuses a file', async ({ page }) => {
  const open = await openImporter(page);
  const reason = async (file: Parameters<typeof open>[0]) => (await open(file)).refused;
  const real = { 'one.xhtml': prose('It') };
  const lock = (algorithm: string) => ({
    name: 'META-INF/encryption.xml',
    text: `<encryption><EncryptedData><EncryptionMethod Algorithm="${algorithm}"/></EncryptedData></encryption>`,
  });

  expect(await reason({ ...makeEpub({}), buffer: Buffer.from('This is a letter. '.repeat(100)) })).toBe(
    'not-epub',
  );
  expect(await reason(makeEpub({ 'one.xhtml': '<img src="a.png"/>' }))).toBe('no-words');
  expect(await reason(makeEpub(real, { more: [lock('http://www.w3.org/2001/04/xmlenc#aes128-cbc')] }))).toBe(
    'locked',
  );
  // Scrambled fonts are no lock.
  expect(
    await reason(makeEpub(real, { more: [lock('http://www.idpf.org/2008/embedding')] })),
  ).toBeUndefined();
  expect(await reason(makeEpub({ 'one.xhtml': '<div>'.repeat(100_000) }))).toBe('broken');
  expect(await reason(makeEpub({ 'one.xhtml': '<b/>'.repeat(300_000) }))).toBe('too-big');
  // Here the browser's own parser would be busy for most of a minute.
  expect(await reason(makeEpub({ 'one.xhtml': `a < b ${'<b/>'.repeat(140_000)}` }))).toBe('broken');
  expect(await reason(makeEpub({ 'one.xhtml': 'word '.repeat(250_001) }))).toBe('too-big');
});

test('stops unpacking a small file that would fill the phone', async ({ page }) => {
  const open = await openImporter(page);
  // 50 MB of page, in a zip that says it is 10 bytes.
  const page50 = { name: 'in/one.xhtml', text: '<p>a</p>'.repeat(6_250_000), says: 10 };
  const bomb = makeEpub({ 'one.xhtml': '' }, { more: [page50] });
  expect(bomb.buffer.length).toBeLessThan(200_000);
  expect((await open(bomb)).refused).toBe('too-big');
});
