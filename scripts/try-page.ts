// Makes photos of paper pages, lets the real Sarvam read them the way the app does, and counts the words that came
// back. Read what it wrote before a change of how a page is cleaned goes live. Costs about Rs 4.
//   node --env-file=.env scripts/try-page.ts <folder>
// <folder> gets each photo, and page.md with every kind of block that Sarvam found and the lines we keep.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import type { Language } from '../shared/languages.ts';
import type { shrink } from '../web/book/photo.ts';
import { linesOf } from '../worker/make/photo-lines.ts';
import { readPage } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { readBlocks } from './book-files.ts';
import { bundle } from './importer.ts';
import { keyOf } from './looks.ts';
import { patiently } from './patiently.ts';

const [folder = ''] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

const ticket = (): Ticket => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(90_000) });

/** The first paragraphs of a chapter, until a page is full. */
function pageOf(id: string, chapter: number, from: number, words: number): string[] {
  const text: string[] = [];
  let count = 0;
  for (const { k, t } of readBlocks(id, chapter).slice(from)) {
    if (k !== 'p' || count >= words) continue;
    text.push(t);
    count += t.split(/\s+/).length;
  }
  return text;
}

type Paper = { name: string; lang: Language; title?: string; text: string[]; tilt?: number; dark?: boolean };
const PAPERS: Paper[] = [
  { name: 'english', lang: 'en', title: 'I. Introduction', text: pageOf('time-machine', 1, 0, 230) },
  { name: 'english-tilted', lang: 'en', text: pageOf('time-machine', 2, 0, 230), tilt: 4, dark: true },
  { name: 'hindi', lang: 'hi', title: 'शतरंज के खिलाड़ी', text: pageOf('shatranj-ke-khiladi', 1, 0, 200) },
  { name: 'hindi-tilted', lang: 'hi', text: pageOf('shatranj-ke-khiladi', 1, 8, 200), tilt: -4, dark: true },
  {
    name: 'tamil',
    lang: 'ta',
    text: [
      'மழை நின்ற பிறகு மீனா தன் தம்பியுடன் ஆற்றங்கரைக்குப் போனாள். அங்கே ஒரு பழைய படகு கட்டப்பட்டிருந்தது.',
      '“இதில் ஏறலாமா?” என்று தம்பி கேட்டான். மீனா சிரித்தாள். படகுக்குள் ஒரு சிறிய நாய்க்குட்டி தூங்கிக்கொண்டிருந்தது.',
    ],
  },
  {
    name: 'bengali',
    lang: 'bn',
    text: [
      'বৃষ্টি থামার পর মিনু তার ভাইকে নিয়ে নদীর ধারে গেল। সেখানে একটা পুরোনো নৌকা বাঁধা ছিল।',
      '“এতে উঠব?” ভাই জিজ্ঞেস করল। মিনু হেসে ফেলল। নৌকার ভিতরে একটা ছোট কুকুরছানা ঘুমিয়ে ছিল।',
    ],
  },
];

const escaped = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

/** A page on a table, seen a little from the side. */
const htmlOf = ({ lang, title, text, tilt = 1, dark }: Paper) => `<!doctype html><html lang="${lang}"><style>
body { margin: 0; height: 2200px; background: #6b5138; display: grid; place-items: center; perspective: 3000px; }
article { width: 1240px; height: 1840px; padding: 90px 110px; background: linear-gradient(100deg, #d8cdb4, #f3ead6 22%, #efe5cf);
  transform: rotate(${tilt}deg) rotateX(7deg) rotateY(-5deg); color: #2a2622; font: 34px/1.6 Georgia, 'Noto Serif', serif;
  filter: blur(0.7px) ${dark ? 'brightness(0.62) contrast(0.85)' : ''}; hyphens: auto; text-align: justify; overflow: hidden; }
header { font-size: 24px; text-align: center; letter-spacing: 3px; } footer { position: absolute; bottom: 60px; left: 0; right: 0; text-align: center; }
h1 { font-size: 48px; text-align: center; } p { margin: 0; text-indent: 1.5em; }
</style><article><header>${escaped(title ?? 'A BOOK')}</header>${title ? `<h1>${escaped(title)}</h1>` : ''}
${text.map((t) => `<p>${escaped(t)}</p>`).join('\n')}<footer>12</footer></article></html>`;

const wordsIn = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

/** How many words of `a` are in `b`, in the same order. */
function inOrder(a: string[], b: string[]): number {
  let before = new Array<number>(b.length + 1).fill(0);
  for (const word of a) {
    const now = [0];
    for (const [j, other] of b.entries())
      now.push(word === other ? (before[j] ?? 0) + 1 : Math.max(before[j + 1] ?? 0, now[j] ?? 0));
    before = now;
  }
  return before.at(-1) ?? 0;
}

/** What the app sends of a photo. */
async function prepared(page: Page, photo: Buffer): Promise<Buffer> {
  await page.addScriptTag({ content: await photoCode });
  const url = await page.evaluate(async (base64) => {
    const { photos } = globalThis as unknown as { photos: { shrink: typeof shrink } };
    const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
    const small = await photos.shrink(new Blob([bytes], { type: 'image/jpeg' }));
    return new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result));
      reader.readAsDataURL(small);
    });
  }, photo.toString('base64'));
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

const photoCode = bundle('web/book/photo.ts', 'photos');
const browser = await chromium.launch();
const report = await Promise.all(
  PAPERS.map(async (paper) => {
    const page = await browser.newPage({ viewport: { width: 1650, height: 2200 } });
    await page.setContent(htmlOf(paper));
    const photo = await prepared(page, await page.screenshot({ type: 'jpeg', quality: 85 }));
    writeFileSync(join(folder, `${paper.name}.jpg`), photo);
    const jpeg = new Uint8Array(photo).buffer;
    const start = Date.now();
    try {
      const blocks = await patiently(() => readPage(ticket(), jpeg, `${paper.lang}-IN`));
      const secs = ((Date.now() - start) / 1000).toFixed(1);
      const lines = linesOf(blocks);
      const wanted = wordsIn([paper.title ?? '', ...paper.text].join(' '));
      const found = wordsIn(lines.map(({ t }) => t).join(' '));
      return [
        `## ${paper.name}: ${inOrder(wanted, found)} of ${wanted.length} words, ${found.length} came back, ${secs} s, ${Math.round(photo.length / 1000)} KB`,
        `Blocks: ${blocks.map(({ layout_tag, text }) => `${layout_tag} (${text.length})`).join(', ')}`,
        ...lines.map(({ k, t }) => `- ${k}: ${t}`),
      ].join('\n');
    } catch (error) {
      return `## ${paper.name}: ${error instanceof Error ? error.message : error}`;
    }
  }),
);
await browser.close();
writeFileSync(join(folder, 'page.md'), report.join('\n\n'));
console.log(report.join('\n\n'));
