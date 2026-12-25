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

export async function personById(db: D1Database, id: string): Promise<Person | null> {
  return db
    .prepare(`SELECT id, coalesce(name,'') AS name, pot FROM people WHERE id=?1`)
    .bind(id)
    .first<Person>();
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

export type NewTelling = Pick<TellingRow, 'id' | 'person_id' | 'reply_to' | 'space_id' | 'story' | 'part'> & {
  consent: number;
};

/** False when the id is taken, or when this person has already answered that telling. */
export async function addTelling(db: D1Database, telling: NewTelling): Promise<boolean> {
  const { id, person_id, reply_to, space_id, story, part, consent } = telling;
  const added = await db
    .prepare(
      `INSERT INTO tellings (id, person_id, reply_to, space_id, story, part, consent, created_at)
       VALUES (?1,?2,?3,?4,?5,?6,?7,?8) ON CONFLICT DO NOTHING RETURNING id`,
    )
    .bind(id, person_id, reply_to, space_id, story, part, consent, Date.now())
    .first();
  return added !== null;
}

export async function removeTelling(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM tellings WHERE id=?1').bind(id).run();
}

/** Clears the way for a new answer when the last one was left halfway. Returns the id it had. */
export async function dropUnfinishedAnswer(
  db: D1Database,
  me: string,
  replyTo: string,
  except: string,
): Promise<string | null> {
  return db
    .prepare('DELETE FROM tellings WHERE person_id=?1 AND reply_to=?2 AND id<>?3 AND ms IS NULL RETURNING id')
    .bind(me, replyTo, except)
    .first<string>('id');
}

/** The voice is there, so the telling is finished and can be shared. */
export async function finishTelling(db: D1Database, id: string, ms: number): Promise<void> {
  await db.prepare('UPDATE tellings SET ms=coalesce(ms,?2) WHERE id=?1').bind(id, ms).run();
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

/** Lets go of a step that failed, so that it can be tried again at once. `tries` is what lease() returned. */
export async function releaseStep(
  db: D1Database,
  telling: string,
  step: string,
  tries: number,
): Promise<void> {
  await db
    .prepare('UPDATE jobs SET lease=0 WHERE telling_id=?1 AND step=?2 AND tries=?3 AND done=0')
    .bind(telling, step, tries)
    .run();
}

export async function isRunning(db: D1Database, telling: string, step: string): Promise<boolean> {
  const running = await db
    .prepare('SELECT 1 FROM jobs WHERE telling_id=?1 AND step=?2 AND done=0 AND lease>=?3')
    .bind(telling, step, Date.now())
    .first();
  return running !== null;
}

/** Sets money aside before it is spent. False when the pot is empty or switched off. */
export async function reserve(db: D1Database, purse: Purse, most: number): Promise<boolean> {
  return (await db.prepare(RESERVE).bind(purse, today(), most).first()) !== null;
}
