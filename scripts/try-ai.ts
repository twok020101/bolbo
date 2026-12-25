// Tries the scene and thing questions on the real Sarvam, with the invented tellings in tests/ai-cases.json.
// Costs well under Rs 1. Run it on the owner’s computer only: npm run try-ai
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { Part } from '../shared/story.ts';
import { allowedThing } from '../worker/make/allowed.ts';
import { ask, MODELS } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { type Question, whichScenes, whichThing } from '../worker/prompts.ts';

/** Each sentence comes with the scenes that fit it. `things` are the drawings that fit the answer. */
type Case = {
  id: string;
  telling: [sentence: string, ...scenes: string[]][];
  answer: string;
  things: string[];
};

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const cases = read<Case[]>('../tests/ai-cases.json');
const part = read<Part>('../stories/bade-bhai-sahab/part-1.json');

const MOST_RUPEES = 5;
/** As in worker/paid/index.ts. */
const RUPEES_A_QUESTION = 0.05;
/** Sarvam's price for a million tokens until the end of 2026, in rupees. */
const PRICE = { in: 10, out: 25 };
const GOOD_ENOUGH = 0.8;

const Usage = z.object({ usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }) });
let rupees = 0;
let slowest = 0;

function stop(why: string): never {
  console.error(why);
  process.exit(1);
}

const key = process.env.SARVAM_API_KEY;
if (!key) stop('SARVAM_API_KEY is not set.');
if (cases.length * 2 * RUPEES_A_QUESTION > MOST_RUPEES) stop(`This could cost more than Rs ${MOST_RUPEES}.`);

async function measured(url: string, init: RequestInit): Promise<Response> {
  const start = performance.now();
  const reply = await fetch(url, init);
  slowest = Math.max(slowest, (performance.now() - start) / 1000);
  if (reply.ok) {
    const { usage } = Usage.parse(await reply.clone().json());
    rupees += (usage.prompt_tokens * PRICE.in + usage.completion_tokens * PRICE.out) / 1_000_000;
  }
  return reply;
}

async function askNow<T>(question: Question<T>): Promise<T | null> {
  const ticket: Ticket = { key: key ?? '', fetch: measured, signal: AbortSignal.timeout(15_000) };
  try {
    return await ask(ticket, MODELS[0], question);
  } catch (error) {
    console.log(`  no answer: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

let sentences = 0;
let fitting = 0;
let rightThings = 0;
let invented = 0;

for (const { id, telling, answer, things } of cases) {
  console.log(id);
  const scenes = await askNow(
    whichScenes(
      part,
      telling.map(([sentence]) => sentence),
      false,
    ),
  );
  for (const [i, [sentence, ...fit]] of telling.entries()) {
    const scene = scenes?.[`line_${i + 1}`] ?? 'nothing';
    sentences++;
    if (fit.includes(scene)) fitting++;
    else console.log(`  ${scene} instead of ${fit.join(' or ')}: ${sentence}`);
  }

  const reply = await askNow(whichThing(part.question.en, answer, false));
  const { name } = reply ? allowedThing(answer, reply) : { name: '' };
  const isRight = things.length ? things.some((thing) => name.includes(thing)) : name === '';
  if (isRight) rightThings++;
  else {
    console.log(`  "${name}" instead of ${things.join(' or ') || 'nothing'}: ${answer}`);
    console.log(`    it answered ${JSON.stringify(reply)}`);
  }
  if (!isRight && name) invented++;
}

const share = fitting / sentences;
console.log(`
Scenes: ${fitting} of ${sentences} fit (${Math.round(share * 100)}%)
Things: ${rightThings} of ${cases.length} right, ${invented} invented
Slowest answer: ${slowest.toFixed(1)} s. The app waits 3 s
Cost: Rs ${rupees.toFixed(2)}`);
process.exitCode = share >= GOOD_ENOUGH && invented === 0 ? 0 : 1;
