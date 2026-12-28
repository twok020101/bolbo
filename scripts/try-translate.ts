// Compares Sarvam Translate with what 105B makes of the same lines, and shows what it writes in the languages that only it
// knows. 105B then says in English what stands there. About Rs 50.
//   node --env-file=.env scripts/try-translate.ts <folder> [ur mai …]
// Then read <folder>/translated.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { type Block, sentencesOf } from '../shared/book.ts';
import { ask, MODELS } from '../worker/paid/sarvam.ts';
import { readBlocks } from './book-files.ts';
import { keyOf } from './looks.ts';
import { patiently } from './patiently.ts';

const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

const LANGUAGES: Record<string, string> = {
  hi: 'Hindi',
  ta: 'Tamil',
  ur: 'Urdu',
  as: 'Assamese',
  mai: 'Maithili',
  ne: 'Nepali',
  sa: 'Sanskrit',
  kok: 'Konkani',
  doi: 'Dogri',
  sd: 'Sindhi',
  ks: 'Kashmiri',
  brx: 'Bodo',
  mni: 'Manipuri',
  sat: 'Santali',
};
/** A story with talk in it, in each of the two languages that our books are in. Each about 500 letters. */
const PLACES: [book: string, chapter: number, block: number, from: string][] = [
  ['alice', 6, 34, 'en'],
  ['shatranj-ke-khiladi', 1, 4, 'hi'],
];

const ticket = () => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });

/** Whole paragraphs, until it is long enough. */
function textFrom(blocks: Block[], at: number): string {
  const said: string[] = [];
  for (const block of blocks.slice(at)) {
    said.push(sentencesOf(block).join('').trim());
    if (said.join('\n').length > 350) break;
  }
  return said.join('\n').slice(0, 900);
}

async function translate(input: string, from: string, to: string): Promise<string> {
  const reply = await fetch('https://api.sarvam.ai/translate', {
    method: 'POST',
    headers: { 'api-subscription-key': keyOf('SARVAM_API_KEY'), 'content-type': 'application/json' },
    body: JSON.stringify({
      input,
      source_language_code: `${from}-IN`,
      target_language_code: `${to}-IN`,
      model: 'sarvam-translate:v1',
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!reply.ok) return `REFUSED ${reply.status}: ${(await reply.text()).slice(0, 200)}`;
  return z.object({ translated_text: z.string() }).parse(await reply.json()).translated_text;
}

const by105B = (text: string, to: string) =>
  patiently(() =>
    ask(ticket(), MODELS[0], {
      system: `Translate this passage from a novel into ${to}, the way a good storyteller says it today. Keep every line. Leave nothing out.`,
      said: { passage: text },
      answer: z.strictObject({ translation: z.string().min(1) }),
      tokens: 3000,
    }),
  ).then(({ translation }) => translation);

const report: string[] = [];
const note = (line: string) => {
  report.push(line);
  writeFileSync(join(folder, 'translated.md'), report.join('\n'));
};

for (const [book, chapter, block, from] of PLACES) {
  const text = textFrom(readBlocks(book, chapter), block);
  note(`\n## ${book} ${chapter}\n\n${text}`);
  for (const [to, name] of Object.entries(LANGUAGES)) {
    if (to === from || (only.length && !only.includes(to))) continue;
    const start = Date.now();
    const said = await translate(text, from, to);
    note(`\n### ${name}\n\n**Sarvam Translate**, ${Date.now() - start} ms: ${said}`);
    try {
      if (['hi', 'ta', 'ur'].includes(to)) note(`\n**105B**: ${await by105B(text, name)}`);
      if (!said.startsWith('REFUSED')) note(`\n**In English again**: ${await by105B(said, 'English')}`);
    } catch (error) {
      note(`\n105B: ${error}`);
    }
    console.log(book, to);
  }
}
