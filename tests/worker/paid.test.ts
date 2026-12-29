import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TellingRow } from '../../worker/db/common.ts';
import { finishStep, lease, type Owner, type Pot } from '../../worker/db/spending.ts';
import { owned } from '../../worker/db/tellings.ts';
import type { Bindings } from '../../worker/env.ts';
import { type BookWork, paid, type Step } from '../../worker/paid/index.ts';
import { Refused } from '../../worker/refused.ts';
import { newPerson, spent, startTelling } from './teller.ts';

beforeEach(async () => {
  await env.DB.prepare(`UPDATE pots SET day_used=0, total_used=0, enabled=1`).run();
});
afterEach(() => void vi.useRealTimers());

async function newTelling(pot: Pot = 'public'): Promise<TellingRow> {
  const me = await newPerson(pot);
  const telling = await owned(env.DB, me.id, await startTelling(me));
  if (!telling) throw new Error('the telling was not started');
  return telling;
}

/** A step that costs 10 paise. It counts its calls, and saves its result in memory. */
function newStep(call: (signal: AbortSignal) => Promise<string> = async () => 'words') {
  const step = {
    calls: 0,
    result: null as string | null,
    name: 'piece:0',
    price: { purse: 'sarvam' as const, most: 10, seconds: 0.5 },
    saved: async () => step.result,
    run: async ({ signal }: { signal: AbortSignal }) => {
      step.calls++;
      step.result = await call(signal);
      return step.result;
    },
  };
  return step satisfies Step<string>;
}

const why = (attempt: Promise<unknown>) =>
  attempt.then(
    () => 'worked',
    (error) => (error instanceof Refused ? error.why : String(error)),
  );
const ownerOf = ({ id }: TellingRow): Owner => ({ kind: 'telling', id });
const fails = () => Promise.reject(new Refused('failed'));
const noCredits = () => Promise.reject(new Refused('resting'));
const leaseRunsOut = (telling: TellingRow) =>
  env.DB.prepare('UPDATE jobs SET lease=1 WHERE telling_id=?1').bind(telling.id).run();

it('pays once for 50 requests at the same time, and gives all of them the result', async () => {
  const telling = await newTelling();
  const step = newStep(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    return 'words';
  });
  const results = await Promise.all(Array.from({ length: 50 }, () => paid({ env, telling }, step)));
  expect(new Set(results)).toEqual(new Set(['words']));
  expect(step.calls).toBe(1);
  expect(await spent('sarvam:public')).toBe(10);
});

it('can be tried again at once after a failure, and stops after 3 tries', async () => {
  const telling = await newTelling();
  const step = newStep(fails);
  for (let i = 0; i < 5; i++) expect(await why(paid({ env, telling }, step))).toBe('failed');
  expect(step.calls).toBe(3);
  expect(await spent('sarvam:public')).toBe(30);
});

it('takes no money and no try when the credits are used up, and works at once when there are new ones', async () => {
  const telling = await newTelling();
  const step = newStep(noCredits);
  for (let i = 0; i < 5; i++) expect(await why(paid({ env, telling }, step))).toBe('resting');
  expect([step.calls, await spent('sarvam:public')]).toEqual([5, 0]);
  expect(await paid({ env, telling }, newStep())).toBe('words');
  expect(await spent('sarvam:public')).toBe(10);
});

describe('a step that counts what its calls cost', () => {
  const counting = (paise: number[], then: () => unknown = () => {}): Step<string> => ({
    ...newStep(),
    counts: true,
    run: async ({ count }) => {
      for (const cost of paise) count?.(cost);
      await then();
      return 'words';
    },
  });
  const spentToday = () =>
    env.DB.prepare(`SELECT day_used FROM pots WHERE id='sarvam:public'`).first<number>('day_used');

  it('gives back what it did not need', async () => {
    await paid({ env, telling: await newTelling() }, counting([1.5, 1.7]));
    expect([await spent('sarvam:public'), await spentToday()]).toEqual([4, 4]);
  });

  it('never costs more than what was set aside', async () => {
    await paid({ env, telling: await newTelling() }, counting([30]));
    expect(await spent('sarvam:public')).toBe(10);
  });

  it('gives nothing back after a failure, because nobody knows what the service took', async () => {
    expect(await why(paid({ env, telling: await newTelling() }, counting([1], fails)))).toBe('failed');
    expect(await spent('sarvam:public')).toBe(10);
  });

  it('pays only for the calls before the credits were used up', async () => {
    const step = counting([1, 2.5], noCredits);
    expect(await why(paid({ env, telling: await newTelling() }, step))).toBe('resting');
    expect(await spent('sarvam:public')).toBe(4);
  });

  it('leaves the limit of the next day alone when it ends after midnight', async () => {
    const step = counting([3], async () => {
      vi.setSystemTime(Date.now() + 24 * 3600_000);
      await paid({ env, telling: await newTelling() }, newStep());
    });
    await paid({ env, telling: await newTelling() }, step);
    expect([await spent('sarvam:public'), await spentToday()]).toEqual([13, 10]);
  });
});

it('never spends more than the pot holds', async () => {
  await env.DB.prepare(`UPDATE pots SET total_used=total_cap-25 WHERE id='sarvam:public'`).run();
  const before = await spent('sarvam:public');
  const tellings = await Promise.all(Array.from({ length: 6 }, () => newTelling()));
  const steps = tellings.map(() => newStep());
  const results = await Promise.all(
    tellings.map((telling, i) => why(paid({ env, telling }, steps[i] ?? newStep()))),
  );
  expect(results.sort()).toEqual(['full', 'full', 'full', 'full', 'worked', 'worked']);
  expect(steps.reduce((sum, { calls }) => sum + calls, 0)).toBe(2);
  expect((await spent('sarvam:public')) - before).toBe(20);
});

it('calls nothing once the owner has stopped all spending', async () => {
  await env.DB.prepare('UPDATE pots SET enabled=0').run();
  for (const pot of ['public', 'judge', 'testing'] as const) {
    const step = newStep();
    expect(await why(paid({ env, telling: await newTelling(pot) }, step))).toBe('full');
    expect(step.calls).toBe(0);
  }
});

it('does not count it as a try when there was no money', async () => {
  const telling = await newTelling();
  await env.DB.prepare('UPDATE pots SET enabled=0').run();
  for (let i = 0; i < 5; i++) expect(await why(paid({ env, telling }, newStep()))).toBe('full');
  await env.DB.prepare('UPDATE pots SET enabled=1').run();
  expect(await paid({ env, telling }, newStep())).toBe('words');
});

it('lets judges use the public pot when their own is empty', async () => {
  await paid({ env, telling: await newTelling('judge') }, newStep());
  expect([await spent('sarvam:judge'), await spent('sarvam:public')]).toEqual([10, 0]);
  await env.DB.prepare(`UPDATE pots SET total_used=total_cap WHERE id='sarvam:judge'`).run();
  await paid({ env, telling: await newTelling('judge') }, newStep());
  expect(await spent('sarvam:public')).toBe(10);
});

it('finds the result when the server stopped before the step was marked done', async () => {
  const telling = await newTelling();
  const step = newStep();
  await lease(env.DB, ownerOf(telling), step.name);
  step.result = 'words from the first try';
  await leaseRunsOut(telling);
  expect(await paid({ env, telling }, step)).toBe('words from the first try');
  expect(step.calls).toBe(0);
});

it('waits for the lease when the server stopped before the result was saved, then pays again', async () => {
  const telling = await newTelling();
  const step = newStep();
  await lease(env.DB, ownerOf(telling), step.name);
  expect(await why(paid({ env, telling }, step))).toBe('busy');
  expect(step.calls).toBe(0);
  await leaseRunsOut(telling);
  expect(await paid({ env, telling }, step)).toBe('words');
  expect(step.calls).toBe(1);
});

it('does not pay again for a finished step whose result is gone', async () => {
  const telling = await newTelling();
  const step = newStep();
  await lease(env.DB, ownerOf(telling), step.name);
  await finishStep(env.DB, ownerOf(telling), step.name);
  await leaseRunsOut(telling);
  expect(await why(paid({ env, telling }, step))).toBe('failed');
  expect(step.calls).toBe(0);
});

it('stops a call that takes too long', async () => {
  const step = newStep(
    (signal) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Refused('failed')))),
  );
  const start = Date.now();
  expect(await why(paid({ env, telling: await newTelling() }, step))).toBe('failed');
  expect(Date.now() - start).toBeLessThan(1000);
});

it('refuses to run for real without a key, instead of making things up', async () => {
  const real: Bindings = { ...env, AI: 'real' };
  const step = newStep();
  expect(await why(paid({ env: real, telling: await newTelling() }, step))).toContain(
    'key for sarvam is missing',
  );
  expect(step.calls).toBe(0);
  expect(await spent('sarvam:public')).toBe(0);
});

describe('a step of a book', () => {
  const newBook = (): BookWork => ({ env, book: crypto.randomUUID(), pots: ['translation'] });

  it('is paid for once, from a pot of its own', async () => {
    const work = newBook();
    const step = newStep();
    const results = await Promise.all(Array.from({ length: 20 }, () => paid(work, step)));
    expect(new Set(results)).toEqual(new Set(['words']));
    expect(step.calls).toBe(1);
    expect([await spent('sarvam:translation'), await spent('sarvam:public')]).toEqual([10, 0]);
    // The same step of another book is another step.
    await paid(newBook(), newStep());
    expect(await spent('sarvam:translation')).toBe(20);
  });

  it('gets 3 new tries each day, until it is done', async () => {
    const work = newBook();
    const step = newStep(fails);
    const tomorrow = () => vi.setSystemTime(Date.now() + 24 * 3600_000);
    for (let i = 0; i < 5; i++) expect(await why(paid(work, step))).toBe('failed');
    expect(step.calls).toBe(3);
    tomorrow();
    for (let i = 0; i < 5; i++) expect(await why(paid(work, step))).toBe('failed');
    expect(step.calls).toBe(6);
    tomorrow();
    await paid(work, newStep());
    tomorrow();
    // Even if its result were lost, nobody pays for it again.
    expect(await why(paid(work, step))).toBe('failed');
    expect(step.calls).toBe(6);
  });

  it('does not give a telling new tries', async () => {
    const telling = await newTelling();
    const step = newStep(fails);
    for (let i = 0; i < 4; i++) await why(paid({ env, telling }, step));
    vi.setSystemTime(Date.now() + 24 * 3600_000);
    expect(await why(paid({ env, telling }, step))).toBe('failed');
    expect(step.calls).toBe(3);
  });
});
