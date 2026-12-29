import { isUpload } from '../../shared/upload.ts';
import { type TellingRow, today } from '../db/common.ts';
import { personById } from '../db/people.ts';
import {
  finishStep,
  giveBack,
  isRunning,
  lease,
  type Owner,
  type Pot,
  type Purse,
  releaseStep,
  reserve,
  type SharedPot,
} from '../db/spending.ts';
import type { Bindings, Person } from '../env.ts';
import { Refused } from '../refused.ts';
import { fakeFetch } from './fake.ts';
import { fakeEars } from './fake-ears.ts';
import { COST } from './sarvam.ts';
import type { Fetch, Ticket } from './ticket.ts';

/** The only door to Sarvam and OpenRouter: nothing is called before its cost is set aside, or paid for twice. */

export type Price = { purse: 'sarvam' | 'draw'; most: number; seconds: number };

/** The most a step can cost, in paise for Sarvam and in cents for pictures, and how long we wait for it. */
export const PRICE = {
  /** Two Saaras calls for one piece. */
  hear: { purse: 'sarvam', most: 50, seconds: 6 },
  /** One Saaras call for one turn of a talk. */
  hearTalk: { purse: 'sarvam', most: 25, seconds: 10 },
  /** A question of at most 28 s, at Rs 0.50 a minute with tax. */
  dictate: { purse: 'sarvam', most: 30, seconds: 12 },
  /** One question to 105B or Prism. */
  ask: { purse: 'sarvam', most: 5, seconds: 3 },
  readAloud: { purse: 'sarvam', most: 60, seconds: 6 },
  /** A minute in which Saaras listens live, at Rs 0.49 with tax. The seconds are for opening the line. */
  minute: { purse: 'sarvam', most: 58, seconds: 8 },
  draw: { purse: 'draw', most: 1, seconds: 20 },
  /** One character in every pose. It took 9 to 19 s. */
  sheet: { purse: 'draw', most: 1, seconds: 35 },
  /** One piece of a page, or all that a telling says, in another language: at most 4,500 tokens there and 3,000 back, at Rs 10 and Rs 25 a million. */
  translate: { purse: 'sarvam', most: 12, seconds: 20 },
  /** One page of a paper book, at Rs 0.50 with tax. */
  readPhoto: { purse: 'sarvam', most: 60, seconds: 38 },
  /** What one word means: at most 1,600 tokens there and 140 back. */
  explain: { purse: 'sarvam', most: 2, seconds: 3 },
} satisfies Record<string, Price>;

/**
 * A question about the text of a book, which can be long: at most one token for each letter there, at Rs 10 a million,
 * and Rs 25 a million for what comes back.
 */
export const priceFor = (letters: number, tokens: number): Price => ({
  purse: 'sarvam',
  most: Math.ceil(letters / 1000 + tokens / 400),
  seconds: 6,
});

/** What a chapter is about, or a question: at most one token for each letter, at Rs 2 a million with tax. */
export const priceOfVectors = (letters: number): Price => ({
  purse: 'sarvam',
  most: Math.ceil(letters / 4000),
  seconds: 20,
});

/** A voice in another language. The calls run side by side, `times` at most. */
export const priceOfVoice = (letters: number, times = 1): Price => ({
  purse: 'sarvam',
  most: Math.ceil(letters * times * COST.letter),
  seconds: 35,
});

/** The teller's own pot pays for a telling, unless `pots` says who does. */
export type Work = { env: Bindings; telling: TellingRow; pots?: (Pot | SharedPot)[] };
/** Whatever is made from a book. When the first pot is empty, the next one pays. */
export type BookWork = { env: Bindings; book: string; pots: (Pot | SharedPot)[] };

/**
 * A page of the shelf serves everyone, so it isn't paid with the money of whoever asked first. An uploaded book has only
 * one reader: the pot of the judges pays for theirs.
 */
export function workOn(env: Bindings, me: Person, book: string, shelf: SharedPot = 'translation'): BookWork {
  return { env, book, pots: isUpload(book) ? potsForOwn(me) : [shelf] };
}

export const potsForOwn = ({ pot }: Person): BookWork['pots'] =>
  pot === 'judge' ? ['judge', 'uploads'] : [pot === 'testing' ? pot : 'uploads'];

const ownerOf = (work: Work | BookWork): Owner =>
  'book' in work ? { kind: 'book', id: work.book } : { kind: 'telling', id: work.telling.id };

export type Step<T> = {
  /** Such as 'piece:0'. Each one is paid for once in a telling or a book. It is logged, so it never holds words. */
  name: string;
  price: Price;
  /** The result of an earlier request, or null. */
  saved: () => Promise<T | null>;
  /** Makes the call and saves its result before returning it. */
  run: (ticket: Ticket) => Promise<T>;
  /**
   * Every call it makes says what it costs, so what was set aside for more of them goes back at the end. Not after a
   * failure, unless the credits were used up: nobody knows then what the service took.
   */
  counts?: true;
};

export async function paid<T>(work: Work | BookWork, step: Step<T>): Promise<T> {
  const { env } = work;
  const owner = ownerOf(work);
  const before = await step.saved();
  if (before !== null) return before;

  const service = serviceFor(env, step.price);
  const tries = await lease(env.DB, owner, step.name);
  if (tries === null) return resultOfOther(env.DB, owner, step);

  const start = Date.now();
  const log = (result: string) =>
    console.log(JSON.stringify({ step: step.name, ms: Date.now() - start, most: step.price.most, result }));
  const day = today();
  let payer: Purse | null = null;
  let cost = 0;
  try {
    payer = await setAside(work, step.price);
    if (!payer) throw new Refused('full');
    const count = (paise: number) => {
      cost += paise;
    };
    const signal = AbortSignal.timeout(step.price.seconds * 1000);
    const result = await step.run({ ...service, signal, ...(step.counts && { count }) });
    await finishStep(env.DB, owner, step.name);
    if (step.counts) await giveBack(env.DB, payer, day, step.price.most - Math.ceil(cost));
    log('done');
    return result;
  } catch (error) {
    log(error instanceof Refused ? error.message : 'broke');
    // Without credits nothing was taken, and it has to work at once when there are new ones.
    const isResting = error instanceof Refused && error.why === 'resting';
    if (payer && isResting) await giveBack(env.DB, payer, day, step.price.most - Math.ceil(cost));
    await releaseStep(env.DB, owner, step.name, tries, payer !== null && !isResting);
    throw error;
  }
}

/** A line to Saaras that stays open. `another` sets the money for one more minute aside, and is false when there is none. */
export type Line = { ticket: Ticket; another: () => Promise<boolean> };

/** Pays minute by minute, because nobody knows how long someone will read. The first one is paid for already. */
export async function paidLine(work: BookWork): Promise<Line> {
  const price = PRICE.minute;
  const service = serviceFor(work.env, price, fakeEars);
  const another = async () => (await setAside(work, price)) !== null;
  if (!(await another())) throw new Refused('full');
  return { ticket: { ...service, signal: AbortSignal.timeout(price.seconds * 1000) }, another };
}

/** A missing key stops everything. It never turns into made-up answers. */
function serviceFor(env: Bindings, { purse }: Price, fake = fakeFetch): { key: string; fetch: Fetch } {
  if (env.AI === 'fake') return { key: 'none', fetch: fake };
  const key = purse === 'sarvam' ? env.SARVAM_API_KEY : env.OPENROUTER_API_KEY;
  if (!key) throw new Error(`AI is 'real', but the key for ${purse} is missing`);
  return { key, fetch: (url, init) => fetch(url, init) };
}

/** Which pot pays for it, or null when every pot that may is empty. */
async function setAside(work: Work | BookWork, { purse, most }: Price): Promise<Purse | null> {
  for (const pot of await potsFor(work)) {
    const payer: Purse = `${purse}:${pot}`;
    if (await reserve(work.env.DB, payer, most)) return payer;
  }
  return null;
}

/** When the judges' pot is empty, they use the public one. */
async function potsFor(work: Work | BookWork): Promise<(Pot | SharedPot)[]> {
  if ('book' in work) return work.pots;
  if (work.pots) return work.pots;
  const person = await personById(work.env.DB, work.telling.person_id);
  if (!person) return [];
  return person.pot === 'judge' ? ['judge', 'public'] : [person.pot];
}

/** A phone may send a request again while the first one is still running. Both get the same answer. */
async function resultOfOther<T>(db: D1Database, owner: Owner, step: Step<T>): Promise<T> {
  const until = Date.now() + step.price.seconds * 1000;
  // Every look is a question to the database, so a long step is looked at less often.
  const pause = Math.max(200, step.price.seconds * 30);
  let running = await isRunning(db, owner, step.name);
  while (running && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, pause));
    running = await isRunning(db, owner, step.name);
  }
  const result = await step.saved();
  if (result !== null) return result;
  throw new Refused(running ? 'busy' : 'failed', 'no result from the other request, or no tries left');
}
