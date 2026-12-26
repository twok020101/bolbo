import type { Person } from '../env.ts';
import { SEE } from './common.ts';
import type { Pot } from './spending.ts';

/** Tellers, viewers and who follows whom. */

export async function personByToken(db: D1Database, tokenHash: string): Promise<Person | null> {
  return db
    .prepare(`SELECT id, coalesce(name,'') AS name, pot, ai FROM people WHERE token_hash=?1`)
    .bind(tokenHash)
    .first<Person>();
}

export async function personById(db: D1Database, id: string): Promise<Person | null> {
  return db
    .prepare(`SELECT id, coalesce(name,'') AS name, pot, ai FROM people WHERE id=?1`)
    .bind(id)
    .first<Person>();
}

export async function addPerson(db: D1Database, tokenHash: string, pot: Pot): Promise<Person> {
  const person: Person = { id: crypto.randomUUID(), name: '', pot, ai: null };
  await db
    .prepare('INSERT INTO people (id, token_hash, pot, created_at) VALUES (?1,?2,?3,?4)')
    .bind(person.id, tokenHash, pot, Date.now())
    .run();
  return person;
}

/**
 * Finds one of our AI storytellers, or adds them, and lets whoever has this token speak as them from now on. An old token
 * stops working. The name stays what it was at first, because it was checked together with what they told.
 */
export async function becomeAiTeller(
  db: D1Database,
  { ai, name, voice, tokenHash }: { ai: string; name: string; voice: string; tokenHash: string },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO people (id, token_hash, name, pot, ai, voice, created_at) VALUES (?1,?2,?3,'testing',?4,?5,?6)
       ON CONFLICT (ai) WHERE ai IS NOT NULL DO UPDATE SET token_hash=excluded.token_hash, voice=excluded.voice`,
    )
    .bind(crypto.randomUUID(), tokenHash, name, ai, voice, Date.now())
    .run();
}

/** The voice of an AI storyteller. Null for people: theirs is their own. */
export const aiVoiceOf = (db: D1Database, id: string) =>
  db.prepare('SELECT voice FROM people WHERE id=?1 AND ai IS NOT NULL').bind(id).first<string>('voice');

/** False once a telling of theirs is for everyone, or is being checked for that: the name is checked with it. */
export async function rename(db: D1Database, me: string, name: string): Promise<boolean> {
  const sql = `UPDATE people SET name=?2 WHERE id=?1
    AND (name=?2 OR NOT EXISTS (SELECT 1 FROM tellings t WHERE t.person_id=?1 AND (t.audience='everyone'
      OR EXISTS (SELECT 1 FROM jobs j WHERE j.telling_id=t.id AND j.step='safe')))) RETURNING id`;
  return (await db.prepare(sql).bind(me, name).first()) !== null;
}

/** Decides whose money their tellings spend. The owner stays on the testing pot. */
export async function moveToPot(db: D1Database, me: string, pot: Pot): Promise<void> {
  await db.prepare(`UPDATE people SET pot=?2 WHERE id=?1 AND pot<>'testing'`).bind(me, pot).run();
}

/** Null unless `me` may see something they told. Otherwise even their name stays private. */
export async function teller(db: D1Database, me: string, id: string) {
  return db
    .prepare(
      `SELECT p.id, coalesce(p.name,'') AS name, p.ai IS NOT NULL AS ai,
         EXISTS (SELECT 1 FROM follows f WHERE f.person_id=?1 AND f.teller_id=p.id) AS followed
       FROM people p WHERE p.id=?2 AND EXISTS (SELECT 1 FROM tellings t WHERE t.person_id=p.id AND ${SEE})`,
    )
    .bind(me, id)
    .first<{ id: string; name: string; ai: number; followed: number }>();
}

export async function follow(db: D1Database, me: string, id: string): Promise<void> {
  await db
    .prepare('INSERT INTO follows (person_id, teller_id) VALUES (?1,?2) ON CONFLICT DO NOTHING')
    .bind(me, id)
    .run();
}

export async function unfollow(db: D1Database, me: string, id: string): Promise<void> {
  await db.prepare('DELETE FROM follows WHERE person_id=?1 AND teller_id=?2').bind(me, id).run();
}
