// What the scripts that draw or try looks share. They run on the owner's computer only: they need the keys.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Character } from '../shared/story.ts';
import type { Ticket } from '../worker/paid/ticket.ts';

const BROTHERS = '../stories/bade-bhai-sahab';
const DOLLARS_A_SHEET = 0.02;
/** In dollars. A script draws nothing that could cost more than `most` in all. */
const purse = { most: 0.2, spent: 0, file: '' };
export const spent = () => `Pictures: $${purse.spent.toFixed(3)}`;

/** For a bigger job. Counts everything ever drawn for this folder, however often the script is started. */
export function spendAtMost(most: number, folder: string): void {
  const file = join(folder, 'dollars.txt');
  Object.assign(purse, { most, file, spent: existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0 });
}

function pay(dollars: number): void {
  purse.spent += dollars;
  if (purse.file) writeFileSync(purse.file, String(purse.spent));
}

const fileOf = (path: string) => readFileSync(new URL(path, import.meta.url));
export const read = <T>(path: string): T => JSON.parse(fileOf(path).toString());

export function keyOf(name: string): string {
  const key = process.env[name];
  if (!key) throw new Error(`${name} is not set.`);
  return key;
}
export const sarvam = (): Ticket => ({
  key: keyOf('SARVAM_API_KEY'),
  fetch,
  signal: AbortSignal.timeout(30_000),
});

/** Keeps results in a folder: what is there already is not paid for again. */
export function resultsIn(folder: string) {
  mkdirSync(folder, { recursive: true });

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

  return { once, onceJson };
}

/** The two brothers' sheets of poses. Every other look is drawn over them. */
export const sheets = () => read<[elder: Character, boy: Character]>(`${BROTHERS}/cast.json`);

const Drawn = z.object({
  data: z.tuple([z.object({ b64_json: z.string().min(1) })], z.unknown()),
  usage: z.object({ cost: z.number().optional() }).optional(),
});

/** Draws a sheet of poses the way the prompt says: over a prepared one, or from the words alone. */
export async function drawSheet(over: Character | undefined, prompt: string): Promise<Buffer> {
  const key = keyOf('OPENROUTER_API_KEY');
  // Asked this way round, a file that holds no number stops it too.
  if (!(purse.spent + DOLLARS_A_SHEET <= purse.most)) {
    throw new Error(`${spent()}, and $${purse.most} is the most.`);
  }
  // Set aside before the call, as in the app: several sheets are drawn at once.
  pay(DOLLARS_A_SHEET);
  const picture = over && fileOf(`${BROTHERS}/${over.sheet}`).toString('base64');
  const reply = await fetch('https://openrouter.ai/api/v1/images', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'black-forest-labs/flux-3-image-klein',
      prompt,
      input_references: picture && [
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${picture}` } },
      ],
      resolution: '1K',
      aspect_ratio: over?.shape ?? '16:9',
      output_format: 'png',
      response_format: 'b64_json',
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!reply.ok) {
    // A refused call is free. One that never answered may not be, and stays counted.
    pay(-DOLLARS_A_SHEET);
    throw new Error(`Drawing failed: ${reply.status} ${(await reply.text()).slice(0, 400)}`);
  }
  const { data, usage } = Drawn.parse(await reply.json());
  pay((usage?.cost ?? DOLLARS_A_SHEET) - DOLLARS_A_SHEET);
  console.log(`  ${over?.id ?? 'from words'} for $${usage?.cost ?? '? (not said)'}`);
  return Buffer.from(data[0].b64_json, 'base64');
}
