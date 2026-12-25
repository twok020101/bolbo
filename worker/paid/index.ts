import type { TellingRow } from '../db/common.ts';
import { personById } from '../db/people.ts';
import { finishStep, isRunning, lease, releaseStep, reserve } from '../db/spending.ts';
import type { Bindings } from '../env.ts';
import { Refused } from '../refused.ts';
import { fakeFetch } from './fake.ts';
import type { Fetch, Ticket } from './ticket.ts';

/** The only door to Sarvam and OpenRouter: nothing is called before its cost is set aside, or paid for twice. */

type Price = { purse: 'sarvam' | 'draw'; most: number; seconds: number };

/** The most a step can cost, in paise for Sarvam and in cents for pictures, and how long we wait for it. */
export const PRICE = {
  /** Two Saaras calls for one piece. */
  hear: { purse: 'sarvam', most: 50, seconds: 6 },
  /** One question to 105B or Prism. */
  ask: { purse: 'sarvam', most: 5, seconds: 3 },
  readAloud: { purse: 'sarvam', most: 60, seconds: 6 },
  draw: { purse: 'draw', most: 1, seconds: 20 },
  /** One character in every pose. It took 9 to 19 s. */
  sheet: { purse: 'draw', most: 1, seconds: 35 },
} satisfies Record<string, Price>;

export type Work = { env: Bindings; telling: TellingRow };

export type Step<T> = {
  /** Such as 'piece:0'. Each one is paid for once in a telling. */
  name: string;
  price: Price;
  /** The result of an earlier request, or null. */
  saved: () => Promise<T | null>;
  /** Makes the call and saves its result before returning it. */
  run: (ticket: Ticket) => Promise<T>;
};

export async function paid<T>({ env, telling }: Work, step: Step<T>): Promise<T> {
  const before = await step.saved();
  if (before !== null) return before;

  const service = serviceFor(env, step.price);
  const tries = await lease(env.DB, telling.id, step.name);
  if (tries === null) return resultOfOther(env.DB, telling.id, step);

  const start = Date.now();
  const log = (result: string) =>
    console.log(JSON.stringify({ step: step.name, ms: Date.now() - start, most: step.price.most, result }));
  try {
    if (!(await setAside(env.DB, telling.person_id, step.price))) throw new Refused('full');
    const result = await step.run({ ...service, signal: AbortSignal.timeout(step.price.seconds * 1000) });
    await finishStep(env.DB, telling.id, step.name);
    log('done');
    return result;
  } catch (error) {
    log(error instanceof Refused ? error.message : 'broke');
    await releaseStep(env.DB, telling.id, step.name, tries);
    throw error;
  }
}

/** A missing key stops everything. It never turns into made-up answers. */
function serviceFor(env: Bindings, { purse }: Price): { key: string; fetch: Fetch } {
  if (env.AI === 'fake') return { key: 'none', fetch: fakeFetch };
  const key = purse === 'sarvam' ? env.SARVAM_API_KEY : env.OPENROUTER_API_KEY;
  if (!key) throw new Error(`AI is 'real', but the key for ${purse} is missing`);
  return { key, fetch: (url, init) => fetch(url, init) };
}

/** When the judges' pot is empty, they use the public one. */
async function setAside(db: D1Database, personId: string, { purse, most }: Price): Promise<boolean> {
  const person = await personById(db, personId);
  if (!person) return false;
  if (await reserve(db, `${purse}:${person.pot}`, most)) return true;
  return person.pot === 'judge' && reserve(db, `${purse}:public`, most);
}

/** A phone may send a request again while the first one is still running. Both get the same answer. */
async function resultOfOther<T>(db: D1Database, telling: string, step: Step<T>): Promise<T> {
  const until = Date.now() + step.price.seconds * 1000;
  let running = await isRunning(db, telling, step.name);
  while (running && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    running = await isRunning(db, telling, step.name);
  }
  const result = await step.saved();
  if (result !== null) return result;
  throw new Refused(running ? 'busy' : 'failed', 'no result from the other request, or no tries left');
}
