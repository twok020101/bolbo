import type { Teller } from '../../shared/api.ts';
import { ids, SEE } from './common.ts';

/** Family links, and what is shared through them. */

const OPEN_LINK = `INSERT INTO members SELECT id, ?1 FROM people WHERE family_token=?2 AND id<>?1
  AND ((SELECT count(*) FROM members WHERE teller_id=people.id)<60
    OR EXISTS (SELECT 1 FROM members WHERE teller_id=people.id AND person_id=?1))
ON CONFLICT DO UPDATE SET person_id=person_id RETURNING teller_id`;

/** The token in their family link. `unused` becomes theirs if they don't have one yet. */
export async function familyToken(db: D1Database, me: string, unused: string): Promise<string | null> {
  return db
    .prepare('UPDATE people SET family_token=coalesce(family_token,?2) WHERE id=?1 RETURNING family_token')
    .bind(me, unused)
    .first<string>('family_token');
}

/** Replaces the link, and shuts out everyone who used the old one. */
export async function renewFamilyToken(db: D1Database, me: string, token: string): Promise<void> {
  await db.batch([
    db.prepare('UPDATE people SET family_token=?2 WHERE id=?1').bind(me, token),
    db.prepare('DELETE FROM members WHERE teller_id=?1').bind(me),
  ]);
}

/** Lets `me` in and says whose link it is. Null when the link is old, full or made up. */
export async function openFamily(db: D1Database, me: string, token: string): Promise<Teller | null> {
  await db.prepare(OPEN_LINK).bind(me, token).run();
  // Tellers open their own link too, to see what they are about to send.
  return db
    .prepare(
      `SELECT id, coalesce(name,'') AS name FROM people p WHERE family_token=?2 AND (id=?1
         OR EXISTS (SELECT 1 FROM members m WHERE m.teller_id=p.id AND m.person_id=?1))`,
    )
    .bind(me, token)
    .first<Teller>();
}

export async function isFamily(db: D1Database, me: string, tellerId: string): Promise<boolean> {
  const sql = 'SELECT 1 FROM members WHERE teller_id=?2 AND person_id=?1';
  return (await db.prepare(sql).bind(me, tellerId).first()) !== null;
}

/** What the teller shared with their family, newest first. Not the answers to it. */
export const familyTellings = (db: D1Database, me: string, tellerId: string) =>
  ids(
    db
      .prepare(
        `SELECT t.id FROM tellings t WHERE t.person_id=?2 AND t.reply_to IS NULL AND t.audience='family' AND ${SEE}
         ORDER BY t.shared_at DESC`,
      )
      .bind(me, tellerId),
  );

/** A telling and its family's answers, in the order they are played. */
export async function filmRows(
  db: D1Database,
  me: string,
  id: string,
): Promise<{ id: string; name: string }[]> {
  const { results } = await db
    .prepare(
      `SELECT t.id, coalesce(o.name,'') AS name FROM tellings t JOIN people o ON o.id=t.person_id
       WHERE (t.id=?2 OR (t.reply_to=?2 AND t.audience='family')) AND ${SEE}
       ORDER BY t.reply_to IS NOT NULL, t.shared_at`,
    )
    .bind(me, id)
    .all<{ id: string; name: string }>();
  return results;
}
