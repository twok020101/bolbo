// Tries how a telling decides what its video looks like, on the invented tellings in tests/looks.json, with the real
// services. Run it on the owner's computer only:
//   node --env-file=../.env scripts/try-looks.ts <folder>              asks Sarvam only, well under Rs 1
//   node --env-file=../.env scripts/try-looks.ts <folder> <id> <id>    also draws these and reads them aloud, 3 cents each
import { z } from 'zod';
import type { Part } from '../shared/story.ts';
import { languageOf } from '../worker/make/language.ts';
import { isLikely, moodOf, sizeOf } from '../worker/make/mood.ts';
import { splitSentences } from '../worker/make/sentences.ts';
import { watchable } from '../worker/make/watchable.ts';
import { ask, chances, MODELS, transcribe } from '../worker/paid/sarvam.ts';
import {
  type BrothersSeen,
  howItFeels,
  howTheyAre,
  newLookOf,
  type Question,
  whichLook,
  whichScenes,
} from '../worker/prompts.ts';
import { drawSheet, keyOf, read, resultsIn, sarvam, sheets, spent } from './looks.ts';

/** `moods`, `size` and `seen` are what a right answer has. In `seen`, `|` is "or". Without `moods`, it is plain. */
type Example = {
  id: string;
  part: number;
  text: string;
  moods: string[];
  /** Of the big brother. */
  size?: string;
  /** On the big brother. */
  glasses?: boolean;
  seen?: string[];
  castOf?: string;
  speaker?: string;
  pace?: number;
};
const STORY = '../stories/bade-bhai-sahab';
const [folder = '', ...wanted] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
const { once, onceJson } = resultsIn(folder);

const askNow = <T>(question: Question<T>) => ask(sarvam(), MODELS[0], question);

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

type Decided = {
  mood: string;
  size: string;
  glasses: Record<keyof BrothersSeen, boolean>;
  feelings: Record<keyof typeof howItFeels, number>;
  brothers: Record<keyof typeof howTheyAre, number>;
  look: BrothersSeen;
};

async function howLikely<K extends string>(
  text: string,
  questions: Record<K, string>,
): Promise<Record<K, number>> {
  const found = await chances(sarvam(), { telling: text }, questions);
  const rounded = Object.keys(questions).map((id, i) => [id, Number((found[i] ?? 0).toFixed(2))]);
  return Object.fromEntries(rounded);
}

async function decide({ text }: Example): Promise<Decided> {
  const [feelings, brothers, look] = await Promise.all([
    howLikely(text, howItFeels),
    howLikely(text, howTheyAre),
    askNow(whichLook(text)),
  ]);
  const size = sizeOf(brothers) ?? 'usual';
  const glasses = {
    big_brother: isLikely(brothers.big_brother_glasses),
    little_brother: isLikely(brothers.little_brother_glasses),
  };
  return { mood: moodOf(feelings, size === 'towering'), size, glasses, feelings, brothers, look };
}

let asked = 0;
let right = 0;
function check(what: string, isRight: boolean): void {
  asked++;
  if (isRight) right++;
  else console.log(`  wrong: ${what}`);
}

function score(example: Example, { mood, size, glasses, look }: Decided): void {
  const moods = example.moods.length ? example.moods : ['plain'];
  check(`mood ${mood}, not ${moods.join(' or ')}`, moods.includes(mood));
  if (example.size) check(`the big brother is ${size}, not ${example.size}`, size === example.size);
  check(
    `glasses ${JSON.stringify(glasses)}`,
    glasses.big_brother === !!example.glasses && !glasses.little_brother,
  );
  const all = Object.values(look)
    .map(({ heard: _, ...seen }) => JSON.stringify(seen).toLowerCase())
    .join();
  for (const word of example.seen ?? []) check(`no ${word}`, new RegExp(word).test(all));
}

/** Everything the stage needs to play an example: the puppets, the voice, its words and its scenes. */
async function film(example: Example, { look, glasses }: Decided, name: string): Promise<void> {
  const part = read<Part>(`${STORY}/part-${example.part}.json`);
  const drawing = async () => {
    // A later part keeps the puppets of the first one.
    if (example.castOf) return;
    const [elder, boy] = sheets();
    await Promise.all([
      once(`${name}.elder.png`, () =>
        drawSheet(elder, newLookOf(elder, look.big_brother, glasses.big_brother)),
      ),
      once(`${name}.boy.png`, () =>
        drawSheet(boy, newLookOf(boy, look.little_brother, glasses.little_brother)),
      ),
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
      const scenes = await askNow(whichScenes(part, texts, false));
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
    console.log(`  ${decided.size} ${JSON.stringify(decided.brothers)}`);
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
console.log(`\n${right} of ${asked} right. ${spent()}`);
