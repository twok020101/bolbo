import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { pots, reserve } from '../../worker/db/spending.ts';
import { person, told } from './helpers.ts';

/** What is done to the pots of an app that is already live. The database here has every migration. */
const lastOf = (file: string, count: number) =>
  env.MIGRATIONS.find(({ name }) => name === file)?.queries.slice(-count) ?? [];
const [addPot = '', lowerPublic = ''] = lastOf('0003_books.sql', 2);
const [addUploads = ''] = lastOf('0004_uploads.sql', 1);

const [countHearts = ''] = lastOf('0005_watched.sql', 1);
const [addVoices = '', lowerAgain = ''] = lastOf('0006_likeness.sql', 2);

const [addTalks = ''] = lastOf('0009_talks.sql', 1);
const [addReading = '', raiseVoices = ''] = lastOf('0010_reading.sql', 2);
const [raiseReading = ''] = lastOf('0011_listening.sql', 1);

const pot = async (id: string) => (await pots(env.DB)).find((one) => one.id === id);
async function moved(used: number, cap: number) {
  await env.DB.prepare(`UPDATE pots SET day_used=0, total_used=?1, total_cap=?2 WHERE id='sarvam:public'`)
    .bind(used, cap)
    .run();
  await env.DB.prepare(lowerPublic).run();
  return pot('sarvam:public');
}

it('adds pots for translation and uploads, and lowers the public one', async () => {
  expect(await pot('sarvam:public')).toMatchObject({ dayCap: 5000, totalCap: 30_000 });
  for (const id of ['sarvam:translation', 'sarvam:uploads'])
    expect(await pot(id)).toMatchObject({ enabled: 1, dayCap: 2000, totalCap: 10_000 });
  expect(await pot('sarvam:voices')).toMatchObject({ enabled: 1, dayCap: 20_000, totalCap: 45_000 });
  expect(await pot('sarvam:reading')).toMatchObject({ enabled: 1, dayCap: 15_000, totalCap: 40_000 });
  expect(await pot('sarvam:talks')).toMatchObject({ enabled: 1, dayCap: 15_000, totalCap: 40_000 });
});

it('opens no new pot while the owner has stopped all spending', async () => {
  await env.DB.prepare(`DELETE FROM pots WHERE id='sarvam:translation'`).run();
  await env.DB.prepare(`DELETE FROM pots WHERE id='sarvam:uploads'`).run();
  await env.DB.prepare(`DELETE FROM pots WHERE id='sarvam:voices'`).run();
  await env.DB.prepare(`DELETE FROM pots WHERE id='sarvam:talks'`).run();
  await env.DB.prepare(`DELETE FROM pots WHERE id='sarvam:reading'`).run();
  await env.DB.prepare('UPDATE pots SET enabled=0').run();
  await env.DB.batch([
    env.DB.prepare(addPot),
    env.DB.prepare(addUploads),
    env.DB.prepare(addVoices),
    env.DB.prepare(addTalks),
    env.DB.prepare(addReading),
  ]);
  expect(await pot('sarvam:translation')).toMatchObject({ enabled: 0 });
  expect(await pot('sarvam:uploads')).toMatchObject({ enabled: 0 });
  expect(await pot('sarvam:voices')).toMatchObject({ enabled: 0 });
  expect(await pot('sarvam:talks')).toMatchObject({ enabled: 0 });
  expect(await pot('sarvam:reading')).toMatchObject({ enabled: 0 });
  await env.DB.prepare('UPDATE pots SET enabled=1').run();
});

it.each([
  ['raised', 30_000, 45_000],
  ['left where the owner put it', 90_000, 90_000],
  ['left closed', 0, 0],
])('the limit for voices is %s', async (_, before, after) => {
  await env.DB.prepare(`UPDATE pots SET total_cap=?1 WHERE id='sarvam:voices'`).bind(before).run();
  await env.DB.prepare(raiseVoices).run();
  expect(await pot('sarvam:voices')).toMatchObject({ totalCap: after });
});

it.each([
  ['raised', 25_000, 40_000],
  ['left closed', 0, 0],
])('the limit for reading aloud is %s', async (_, before, after) => {
  await env.DB.prepare(`UPDATE pots SET total_cap=?1 WHERE id='sarvam:reading'`).bind(before).run();
  await env.DB.prepare(raiseReading).run();
  expect(await pot('sarvam:reading')).toMatchObject({ totalCap: after });
});

it.each([
  ['as it was', 50_000, 35_000],
  ['raised by the owner', 60_000, 45_000],
  ['lowered a little', 40_000, 35_000],
  ['lowered a lot', 10_000, 10_000],
  ['closed', 0, 0],
])('takes Rs 150 from the public pot, at most: %s', async (_, before, after) => {
  expect(await moved(0, before)).toMatchObject({ totalCap: after });
});

it('takes another Rs 50 for voices, but never leaves the public pot under Rs 300 by that', async () => {
  const lowered = async (cap: number) => {
    await moved(0, cap);
    await env.DB.prepare(lowerAgain).run();
    return (await pot('sarvam:public'))?.totalCap;
  };
  expect(await lowered(50_000)).toBe(30_000);
  expect(await lowered(60_000)).toBe(40_000);
  expect(await lowered(10_000)).toBe(10_000);
});

it('leaves a pot that has already used more than its new limit empty, until the owner raises it', async () => {
  expect(await moved(42_000, 50_000)).toMatchObject({ totalUsed: 42_000, totalCap: 35_000 });
  expect(await reserve(env.DB, 'sarvam:public', 5)).toBe(false);
  await env.DB.prepare(`UPDATE pots SET total_cap=43000 WHERE id='sarvam:public'`).run();
  expect(await reserve(env.DB, 'sarvam:public', 5)).toBe(true);
});

it('counts whoever liked a telling before as someone who watched it', async () => {
  const [teller, fan, reporter] = await Promise.all([person('मीरा'), person('राजू'), person()]);
  const id = await told(teller, { audience: 'everyone', review: 'approved' });
  await fan.send('PUT', `/api/tellings/${id}/heart`);
  await reporter.send('PUT', `/api/tellings/${id}/report`);
  await env.DB.prepare(countHearts).run();
  const { results } = await env.DB.prepare(
    'SELECT telling_id AS id, person_id AS who, heard FROM watched',
  ).all();
  expect(results).toEqual([{ id, who: fan.id, heard: 4500 }]);
});
