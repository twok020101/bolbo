import type { PotSize, PotState } from '../../shared/admin.ts';
import type { Language } from '../../shared/languages.ts';
import { today } from './common.ts';

/** What keeps the costs down: five tellings a day, one payment for each step, and pots of money. */

/** Whose money a telling spends. */
export type Pot = 'public' | 'judge' | 'testing';
/**
 * What serves everyone has pots of its own: one for translations, of the shelf and of what people say, one for voices in
 * other languages, one for reading the shelf aloud, and one for talks with someone from a book. Another is for uploads.
 */
export type SharedPot = 'translation' | 'voices' | 'reading' | 'uploads' | 'talks';

export type Purse = `${'sarvam' | 'draw'}:${Pot | SharedPot}`;

/** What a paid step belongs to. The steps of a telling go when it is deleted. */
export type Owner = { kind: 'telling' | 'book'; id: string };

const START = `UPDATE people SET made=(CASE WHEN day=?2 THEN made ELSE 0 END)+1, day=?2
WHERE id=?1 AND (pot='testing' OR (CASE WHEN day=?2 THEN made ELSE 0 END)<5) RETURNING pot`;

const LEASE = `INSERT INTO jobs (telling_id,step,lease) VALUES (?1,?2,?3+40000)
ON CONFLICT DO UPDATE SET lease=?3+40000, tries=tries+1 WHERE done=0 AND lease<?3 AND tries<?4 RETURNING tries`;

/** The same for a book, where the tries start again each day (?5): a failure must not last for ever, for everyone. */
const LEASE_FOR_BOOK = `INSERT INTO book_jobs (book_id,step,lease,day) VALUES (?1,?2,?3+40000,?5)
ON CONFLICT DO UPDATE SET lease=?3+40000, tries=(CASE WHEN day=?5 THEN tries ELSE 0 END)+1, day=?5
WHERE done=0 AND lease<?3 AND (CASE WHEN day=?5 THEN tries ELSE 0 END)<?4 RETURNING tries`;

const TABLE = { telling: 'jobs', book: 'book_jobs' };
/** One step: ?1 is the id of its owner, ?2 its name. */
const THIS_STEP = { telling: 'telling_id=?1 AND step=?2', book: 'book_id=?1 AND step=?2' };

const RESERVE = `UPDATE pots SET day_used=(CASE WHEN day=?2 THEN day_used ELSE 0 END)+?3, day=?2, total_used=total_used+?3
WHERE id=?1 AND enabled=1 AND total_used+?3<=total_cap
  AND (CASE WHEN day=?2 THEN day_used ELSE 0 END)+?3<=day_cap RETURNING total_used`;

const GIVE_BACK = `UPDATE pots SET total_used=total_used-?3, day_used=day_used-(CASE WHEN day=?2 THEN ?3 ELSE 0 END)
WHERE id=?1`;

/** Counts one telling towards today's five. False when they are used up. */
export async function countTelling(db: D1Database, me: string): Promise<boolean> {
  return (await db.prepare(START).bind(me, today()).first()) !== null;
}

/** The same as in START. */
const TELLINGS_A_DAY = 5;

/** How many more tellings they can start today. The testing pot never runs out. */
export async function tellingsLeft(db: D1Database, me: string): Promise<number> {
  const made = await db
    .prepare(`SELECT made FROM people WHERE id=?1 AND day=?2 AND pot<>'testing'`)
    .bind(me, today())
    .first<number>('made');
  return Math.max(0, TELLINGS_A_DAY - (made ?? 0));
}

/** Takes a paid step for 40 s. Null when it is done, already running, or out of tries. */
export async function lease(
  db: D1Database,
  { kind, id }: Owner,
  step: string,
  tries = 3,
): Promise<number | null> {
  const taken =
    kind === 'telling'
      ? db.prepare(LEASE).bind(id, step, Date.now(), tries)
      : db.prepare(LEASE_FOR_BOOK).bind(id, step, Date.now(), tries, today());
  return taken.first<number>('tries');
}

export async function finishStep(db: D1Database, { kind, id }: Owner, step: string): Promise<void> {
  await db.prepare(`UPDATE ${TABLE[kind]} SET done=1 WHERE ${THIS_STEP[kind]}`).bind(id, step).run();
}

/**
 * Lets go of a step that failed, so that it can be tried again at once. `tries` is what lease() returned.
 * One that was never `paid`, because the pot was empty, doesn't count as a try.
 */
export async function releaseStep(
  db: D1Database,
  { kind, id }: Owner,
  step: string,
  tries: number,
  paid: boolean,
): Promise<void> {
  await db
    .prepare(
      `UPDATE ${TABLE[kind]} SET lease=0, tries=tries-?4 WHERE ${THIS_STEP[kind]} AND tries=?3 AND done=0`,
    )
    .bind(id, step, tries, Number(!paid))
    .run();
}

/** What was deleted can be made again, as long as there are tries left. One that is being made goes on. */
export const forgetVoices = (db: D1Database, telling: string, lang: Language | '' = '') =>
  forget(db, telling, `voice-${lang}`);
export const forgetTranslations = (db: D1Database, telling: string) =>
  Promise.all([forgetVoices(db, telling), forget(db, telling, 'subtitles-')]);

async function forget(
  db: D1Database,
  telling: string,
  start: `voice-${string}` | 'subtitles-',
): Promise<void> {
  await db
    .prepare('UPDATE jobs SET done=0, lease=0 WHERE telling_id=?1 AND step LIKE ?2 AND done=1')
    .bind(telling, `${start}%`)
    .run();
}

export async function isRunning(db: D1Database, { kind, id }: Owner, step: string): Promise<boolean> {
  const running = await db
    .prepare(`SELECT 1 FROM ${TABLE[kind]} WHERE ${THIS_STEP[kind]} AND done=0 AND lease>=?3`)
    .bind(id, step, Date.now())
    .first();
  return running !== null;
}

/** Sets money aside before it is spent. False when the pot is empty or switched off. */
export async function reserve(db: D1Database, purse: Purse, most: number): Promise<boolean> {
  return (await db.prepare(RESERVE).bind(purse, today(), most).first()) !== null;
}

/** What was set aside on `day` and not spent. Today's limit has nothing of it when that was yesterday. */
export async function giveBack(db: D1Database, purse: Purse, day: string, unspent: number): Promise<void> {
  if (unspent <= 0) return;
  await db.prepare(GIVE_BACK).bind(purse, day, unspent).run();
}

export async function pots(db: D1Database): Promise<PotState[]> {
  const { results } = await db
    .prepare(
      `SELECT id, enabled, CASE WHEN day=?1 THEN day_used ELSE 0 END AS dayUsed, day_cap AS dayCap,
         total_used AS totalUsed, total_cap AS totalCap FROM pots ORDER BY id DESC`,
    )
    .bind(today())
    .all<PotState>();
  return results;
}

/** False when there is no such pot. */
export async function resizePot(db: D1Database, id: string, size: PotSize): Promise<boolean> {
  const sql = 'UPDATE pots SET day_cap=?2, total_cap=?3 WHERE id=?1 RETURNING id';
  return (await db.prepare(sql).bind(id, size.dayCap, size.totalCap).first()) !== null;
}

/** Stops or restarts every paid call, at once. */
export async function allowSpending(db: D1Database, allowed: boolean): Promise<void> {
  await db.prepare('UPDATE pots SET enabled=?1').bind(Number(allowed)).run();
}
