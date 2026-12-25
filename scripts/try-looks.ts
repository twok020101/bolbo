// Makes example videos for tests/looks.json with the real Sarvam and OpenRouter: how each telling looks, its puppets, its
// voice and its scenes. Costs about 10 cents and Rs 1. Run it on the owner's computer only:
//   node --env-file=../.env scripts/try-looks.ts <folder for the results> [id of one telling]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Part } from '../shared/story.ts';
import { languageOf } from '../worker/make/language.ts';
import { splitSentences } from '../worker/make/sentences.ts';
import { watchable } from '../worker/make/watchable.ts';
import { ask, MODELS, transcribe } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { type Look, type Question, sheetOf, whichLook, whichScenes } from '../worker/prompts.ts';

type Example = { id: string; part: number; castOf?: string; speaker: string; pace: number; text: string };

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const sheet = readFileSync(new URL('../stories/bade-bhai-sahab/cast.jpg', import.meta.url)).toString(
  'base64',
);
const [folder = '', only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

/** It stops before a picture that could cost more than this in all. In dollars. */
const MOST_DOLLARS = 0.3;
let dollars = 0;

function keyOf(name: string): string {
  const key = process.env[name];
  if (!key) throw new Error(`${name} is not set.`);
  return key;
}
const sarvam = (): Ticket => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(30_000) });
const askNow = <T>(question: Question<T>) => ask(sarvam(), MODELS[0], question);

/** Done once: what is in the folder already is not paid for again. */
async function once(name: string, make: () => Promise<Buffer | string>): Promise<Buffer> {
  const path = join(folder, name);
  if (!existsSync(path)) {
    const start = performance.now();
    writeFileSync(path, await make());
    console.log(`  ${name}: ${((performance.now() - start) / 1000).toFixed(1)} s`);
  }
  return readFileSync(path);
}
const onceJson = async <T>(name: string, make: () => Promise<T>): Promise<T> =>
  JSON.parse((await once(name, async () => JSON.stringify(await make(), null, 2))).toString());

const Drawn = z.object({
  data: z.tuple([z.object({ b64_json: z.string().min(1) })], z.unknown()),
  usage: z.object({ cost: z.number().optional() }).optional(),
});

async function drawSheet({ big_brother, little_brother }: Look): Promise<Buffer> {
  if (dollars > MOST_DOLLARS - 0.05) throw new Error(`Already spent $${dollars.toFixed(3)}.`);
  const reply = await fetch('https://openrouter.ai/api/v1/images', {
    method: 'POST',
    headers: { authorization: `Bearer ${keyOf('OPENROUTER_API_KEY')}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'black-forest-labs/flux-3-image-klein',
      prompt: sheetOf(big_brother.looks, little_brother.looks),
      input_references: [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${sheet}` } }],
      resolution: '2K',
      aspect_ratio: '4:3',
      output_format: 'png',
      response_format: 'b64_json',
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!reply.ok) throw new Error(`Drawing failed: ${reply.status} ${(await reply.text()).slice(0, 400)}`);
  const { data, usage } = Drawn.parse(await reply.json());
  dollars += usage?.cost ?? 0.03;
  console.log(`  a sheet for $${usage?.cost ?? '? (not said)'}`);
  return Buffer.from(data[0].b64_json, 'base64');
}

async function readAloud({ text, speaker, pace }: Example): Promise<Buffer> {
  const reply = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': keyOf('SARVAM_API_KEY'), 'content-type': 'application/json' },
    body: JSON.stringify({
      text,
      speaker,
      pace,
      temperature: 0.9,
      language_code: languageOf(text),
      model: 'bulbul:v4-flash',
      output_audio_codec: 'mp3',
      speech_sample_rate: 24_000,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!reply.ok)
    throw new Error(`Reading aloud failed: ${reply.status} ${(await reply.text()).slice(0, 400)}`);
  const { audios } = z.object({ audios: z.array(z.string()) }).parse(await reply.json());
  return Buffer.from(audios[0] ?? '', 'base64');
}

async function make(example: Example): Promise<void> {
  const file = example.id.replaceAll(/[^a-z0-9]+/g, '-');
  console.log(example.id);
  const part = read<Part>(`../stories/bade-bhai-sahab/part-${example.part}.json`);
  const look = await onceJson(`${file}.look.json`, () => askNow(whichLook(example.text)));
  console.log(`  ${JSON.stringify(look)}`);
  // A later part keeps the puppets of the first one.
  if (!example.castOf) await once(`${file}.sheet.png`, () => drawSheet(look));
  const voice = await once(`${file}.mp3`, () => readAloud(example));
  const words = await onceJson(`${file}.words.json`, async () =>
    (await transcribe(sarvam(), new Uint8Array(voice).buffer, 'codemix', part.names)).flatMap(
      ({ text, start, end }) => (start === null || end === null ? [] : [{ w: text, s: start, e: end }]),
    ),
  );
  await onceJson(`${file}.lines.json`, async () => {
    const sentences = splitSentences(words);
    const scenes = await askNow(
      whichScenes(
        part,
        sentences.map(({ text }) => text),
      ),
    );
    const matched = sentences.map(({ from, to }, i) => ({
      from,
      to,
      scene: scenes[`line_${i + 1}`] ?? 'teller',
    }));
    return watchable(
      matched,
      words,
      part.scenes.map(({ id }) => id),
      words.at(-1)?.e ?? 0,
    );
  });
}

for (const example of read<Example[]>('../tests/looks.json')) {
  if (only && example.id !== only) continue;
  // One that fails must not stop the others.
  await make(example).catch((error: unknown) =>
    console.error(`  ${error instanceof Error ? error.message : error}`),
  );
}
console.log(`Pictures: $${dollars.toFixed(3)}`);
