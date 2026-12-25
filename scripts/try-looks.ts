// Tries how a telling decides what its video looks like, on the invented tellings in tests/looks.json, with the real
// services. Run it on the owner's computer only:
//   node --env-file=../.env scripts/try-looks.ts <folder>              asks Sarvam only, well under Rs 1
//   node --env-file=../.env scripts/try-looks.ts <folder> <id> <id>    also draws these and reads them aloud, 3 cents each
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Character, Part } from '../shared/story.ts';
import { languageOf } from '../worker/make/language.ts';
import { splitSentences } from '../worker/make/sentences.ts';
import { watchable } from '../worker/make/watchable.ts';
import { ask, chances, MODELS, transcribe } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import {
  howBigHeIs,
  howItFeels,
  type Look,
  newLookOf,
  type Question,
  type Seen,
  whichLook,
  whichScenes,
} from '../worker/prompts.ts';

/** `moods`, `size` and `seen` are what a right answer has. In `seen`, `|` is "or". Without `moods`, it is plain. */
type Example = {
  id: string;
  part: number;
  text: string;
  moods: string[];
  /** Of the big brother. */
  size?: string;
  seen?: string[];
  castOf?: string;
  speaker?: string;
  pace?: number;
};
const STORY = '../stories/bade-bhai-sahab';
const fileOf = (path: string) => readFileSync(new URL(path, import.meta.url));
const read = <T>(path: string): T => JSON.parse(fileOf(path).toString());
const [folder = '', ...wanted] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

/** It draws nothing that could cost more than this in all, in dollars. */
const MOST_DOLLARS = 0.2;
const DOLLARS_A_SHEET = 0.02;
/** Under this, no feeling is strong enough to change the stage, or anyone's size. */
const STRONG = 0.5;
let dollars = 0;

function keyOf(name: string): string {
  const key = process.env[name];
  if (!key) throw new Error(`${name} is not set.`);
  return key;
}
const sarvam = (): Ticket => ({
  key: keyOf('SARVAM_API_KEY'),
  fetch,
  signal: AbortSignal.timeout(30_000),
});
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

async function drawSheet(character: Character, look: Seen): Promise<Buffer> {
  if (dollars + DOLLARS_A_SHEET > MOST_DOLLARS) throw new Error(`Already spent $${dollars.toFixed(3)}.`);
  // Set aside before the call, as in the app: two sheets are drawn at once.
  dollars += DOLLARS_A_SHEET;
  const sheet = fileOf(`${STORY}/${character.sheet}`).toString('base64');
  const reply = await fetch('https://openrouter.ai/api/v1/images', {
    method: 'POST',
    headers: { authorization: `Bearer ${keyOf('OPENROUTER_API_KEY')}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'black-forest-labs/flux-3-image-klein',
      prompt: newLookOf(character, look),
      input_references: [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${sheet}` } }],
      resolution: '1K',
      aspect_ratio: character.shape,
      output_format: 'png',
      response_format: 'b64_json',
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!reply.ok) throw new Error(`Drawing failed: ${reply.status} ${(await reply.text()).slice(0, 400)}`);
  const { data, usage } = Drawn.parse(await reply.json());
  dollars += (usage?.cost ?? DOLLARS_A_SHEET) - DOLLARS_A_SHEET;
  console.log(`  ${character.id} for $${usage?.cost ?? '? (not said)'}`);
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

type Chances = Record<string, number>;
type Decided = { mood: string; size: string; feelings: Chances; sizes: Chances; look: Look };

async function howLikely(text: string, questions: Record<string, string>): Promise<Chances> {
  const found = await chances(sarvam(), { telling: text }, questions);
  return Object.fromEntries(Object.keys(questions).map((id, i) => [id, Number((found[i] ?? 0).toFixed(2))]));
}

const likeliest = (found: Chances, otherwise: string): string => {
  const [id = '', chance = 0] = Object.entries(found).sort(([, a], [, b]) => b - a)[0] ?? [];
  return chance < STRONG ? otherwise : id;
};

async function decide({ text }: Example): Promise<Decided> {
  const [feelings, sizes, look] = await Promise.all([
    howLikely(text, howItFeels),
    howLikely(text, howBigHeIs),
    askNow(whichLook(text)),
  ]);
  return { mood: likeliest(feelings, 'plain'), size: likeliest(sizes, 'usual'), feelings, sizes, look };
}

let asked = 0;
let right = 0;
function check(what: string, isRight: boolean): void {
  asked++;
  if (isRight) right++;
  else console.log(`  wrong: ${what}`);
}

function score(example: Example, { mood, size, look }: Decided): void {
  const moods = example.moods.length ? example.moods : ['plain'];
  check(`mood ${mood}, not ${moods.join(' or ')}`, moods.includes(mood));
  if (example.size) check(`the big brother is ${size}, not ${example.size}`, size === example.size);
  const all = Object.values(look)
    .map(({ heard: _, ...seen }) => JSON.stringify(seen).toLowerCase())
    .join();
  for (const word of example.seen ?? []) check(`no ${word}`, new RegExp(word).test(all));
}

/** Everything the stage needs to play an example: the puppets, the voice, its words and its scenes. */
async function film(example: Example, { look }: Decided, name: string): Promise<void> {
  const part = read<Part>(`${STORY}/part-${example.part}.json`);
  const drawing = async () => {
    // A later part keeps the puppets of the first one.
    if (example.castOf) return;
    const [elder, boy] = read<[Character, Character]>(`${STORY}/cast.json`);
    await Promise.all([
      once(`${name}.elder.png`, () => drawSheet(elder, look.big_brother)),
      once(`${name}.boy.png`, () => drawSheet(boy, look.little_brother)),
    ]);
  };
  const talking = async () => {
    const voice = await once(`${name}.mp3`, () => readAloud(example));
    const words = await onceJson(`${name}.words.json`, async () =>
      (await transcribe(sarvam(), new Uint8Array(voice).buffer, 'codemix', part.names)).flatMap(
        ({ text, start, end }) => (start === null || end === null ? [] : [{ w: text, s: start, e: end }]),
      ),
    );
    await onceJson(`${name}.lines.json`, async () => {
      const sentences = splitSentences(words);
      const texts = sentences.map(({ text }) => text);
      const scenes = await askNow(whichScenes(part, texts));
      return watchable(
        sentences.map(({ from, to }, i) => ({ from, to, scene: scenes[`line_${i + 1}`] ?? 'teller' })),
        words,
        part.scenes.map(({ id }) => id),
        words.at(-1)?.e ?? 0,
      );
    });
  };
  await Promise.all([drawing(), talking()]);
}

for (const example of read<Example[]>('../tests/looks.json')) {
  const name = example.id.replaceAll(/[^a-z0-9]+/g, '-');
  console.log(example.id);
  try {
    const decided = await onceJson(`${name}.look.json`, () => decide(example));
    console.log(`  ${decided.mood} ${JSON.stringify(decided.feelings)}`);
    console.log(`  ${decided.size} ${JSON.stringify(decided.sizes)}`);
    for (const [who, seen] of Object.entries(decided.look)) console.log(`  ${who}: ${JSON.stringify(seen)}`);
    score(example, decided);
    if (wanted.includes(example.id) || wanted.includes(example.castOf ?? '')) {
      await film(example, decided, name);
    }
  } catch (error) {
    // One that fails must not stop the others.
    console.log(`  ${error instanceof Error ? error.message : error}`);
  }
}
console.log(`\n${right} of ${asked} right. Pictures: $${dollars.toFixed(3)}`);
