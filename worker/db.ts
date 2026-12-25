import type { Audience, Review } from '../shared/api.ts';
import type { Person } from './env.ts';

/** Every query lives here. The ones in capitals are explained in docs/contracts.md and must not be reworded. */

export type Pot = 'public' | 'judge' | 'testing';
export type Purse = `${'sarvam' | 'draw'}:${Pot}`;

export type TellingRow = {
  id: string;
  person_id: string;
  reply_to: string | null;
  space_id: string;
  story: string;
  part: number;
  audience: Audience;
  review: Review;
  ms: number | null;
  shared_at: number | null;
};

/** May ?1 see telling t? (?1 is '' without a cookie.) */
export const SEE = `(t.person_id=?1 OR t.public=1 OR (t.audience='family' AND t.review<>'removed'
  AND (t.space_id=?1 OR EXISTS (SELECT 1 FROM members m WHERE m.teller_id=t.space_id AND m.person_id=?1))
  AND (t.reply_to IS NULL OR EXISTS (SELECT 1 FROM tellings p WHERE p.id=t.reply_to AND p.audience<>'me' AND p.review<>'removed'))))`;

const START = `UPDATE people SET made=(CASE WHEN day=?2 THEN made ELSE 0 END)+1, day=?2
WHERE id=?1 AND (pot='testing' OR (CASE WHEN day=?2 THEN made ELSE 0 END)<5) RETURNING pot`;

const LEASE = `INSERT INTO jobs (telling_id,step,lease) VALUES (?1,?2,?3+40000)
ON CONFLICT DO UPDATE SET lease=?3+40000, tries=tries+1 WHERE done=0 AND lease<?3 AND tries<?4 RETURNING tries`;

const RESERVE = `UPDATE pots SET day_used=(CASE WHEN day=?2 THEN day_used ELSE 0 END)+?3, day=?2, total_used=total_used+?3
WHERE id=?1 AND enabled=1 AND total_used+?3<=total_cap
  AND (CASE WHEN day=?2 THEN day_used ELSE 0 END)+?3<=day_cap RETURNING total_used`;

/** Days start at midnight in India. */
export const today = (now = Date.now()) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);

/* People */

export async function personByToken(db: D1Database, tokenHash: string): Promise<Person | null> {
  return db
    .prepare(`SELECT id, coalesce(name,'') AS name, pot FROM people WHERE token_hash=?1`)
    .bind(tokenHash)
    .first<Person>();
}

export async function addPerson(db: D1Database, tokenHash: string, pot: Pot): Promise<Person> {
  const person: Person = { id: crypto.randomUUID(), name: '', pot };
  await db
    .prepare('INSERT INTO people (id, token_hash, pot, created_at) VALUES (?1,?2,?3,?4)')
    .bind(person.id, tokenHash, pot, Date.now())
    .run();
  return person;
}

/* Tellings */

/** Null unless `me` may see it. Every read of a telling starts here. */
export async function visible(db: D1Database, me: string, id: string): Promise<TellingRow | null> {
  return db.prepare(`SELECT * FROM tellings t WHERE t.id=?2 AND ${SEE}`).bind(me, id).first<TellingRow>();
}

/** Null unless it is the voice of `me`. Every write to a telling starts here. */
export async function owned(db: D1Database, me: string, id: string): Promise<TellingRow | null> {
  return db.prepare('SELECT * FROM tellings WHERE id=?2 AND person_id=?1').bind(me, id).first<TellingRow>();
}

/** Counts one telling towards today's five. False when they are used up. */
export async function countTelling(db: D1Database, me: string): Promise<boolean> {
  return (await db.prepare(START).bind(me, today()).first()) !== null;
}

/* Paid steps */

/** Takes a paid step for 40 s. Null when it is done, already running, or out of tries. */
export async function lease(
  db: D1Database,
  telling: string,
  step: string,
  tries = 3,
): Promise<number | null> {
  return db.prepare(LEASE).bind(telling, step, Date.now(), tries).first<number>('tries');
}

export async function finishStep(db: D1Database, telling: string, step: string): Promise<void> {
  await db.prepare('UPDATE jobs SET done=1 WHERE telling_id=?1 AND step=?2').bind(telling, step).run();
}

/** Sets money aside before it is spent. False when the pot is empty or switched off. */
export async function reserve(db: D1Database, purse: Purse, most: number): Promise<boolean> {
  return (await db.prepare(RESERVE).bind(purse, today(), most).first()) !== null;
}
