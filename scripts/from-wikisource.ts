// Makes an EPUB of one story on Wikisource, for scripts/add-book.ts. It asks Wikisource's interface for programs:
//   node scripts/from-wikisource.ts <language> "<page>" <file.epub>
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { makeEpub } from '../tests/e2e/made-up-book.ts';

const [lang, title, file] = process.argv.slice(2);
if (!lang || !title || !file)
  throw new Error('Which story? node scripts/from-wikisource.ts hi "<page>" <file.epub>');

const address = new URL(`https://${lang}.wikisource.org/w/api.php`);
address.search = new URLSearchParams({
  action: 'parse',
  page: title,
  prop: 'text',
  format: 'json',
  formatversion: '2',
  redirects: '1',
}).toString();
const reply = await fetch(address, { headers: { 'user-agent': 'story-importer/1.0' } });
if (!reply.ok) throw new Error(`Wikisource answered ${reply.status}`);
const { parse, error } = (await reply.json()) as { parse?: { text: string }; error?: { info: string } };
if (!parse) throw new Error(error?.info ?? 'Wikisource sent no text');

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(parse.text);
/** The story itself, without the page numbers, notes and boxes around it. */
const paragraphs = await page.evaluate(() => {
  const around =
    'table, style, .noprint, .ws-noexport, .pagenum, .reference, .mw-editsection, #headertemplate';
  for (const one of document.querySelectorAll(around)) one.remove();
  for (const line of document.querySelectorAll('br')) line.replaceWith(' ');
  return [...document.querySelectorAll('p')].map((one) =>
    (one.textContent ?? '').replace(/\s+/g, ' ').trim(),
  );
});
await browser.close();

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const story = paragraphs.filter(Boolean).map((text) => `<p>${escaped(text)}</p>`);
if (story.length === 0) throw new Error('There is no story on that page.');
const name = title.split('/').at(-1) ?? title;
const { buffer } = makeEpub(
  { 'story.xhtml': `<h1>${escaped(name)}</h1>${story.join('')}` },
  { title: name, lang },
);
writeFileSync(file, buffer);
console.log(`${story.length} paragraphs in ${file}`);
