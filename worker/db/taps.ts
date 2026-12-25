import type { Watched } from '../../shared/api.ts';
import { startOfToday } from './common.ts';

/** Hearts, “Phir kya hua?” and reports, and how far people watch. */

export async function tap(db: D1Database, me: string, id: string, kind: 'heart' | 'ask'): Promise<void> {
  await db
    .prepare(
      'INSERT INTO taps (telling_id, person_id, kind, created_at) VALUES (?1,?2,?3,?4) ON CONFLICT DO NOTHING',
    )
    .bind(id, me, kind, Date.now())
    .run();
}

export async function takeHeartBack(db: D1Database, me: string, id: string): Promise<void> {
  const sql = `DELETE FROM taps WHERE telling_id=?1 AND person_id=?2 AND kind='heart'`;
  await db.prepare(sql).bind(id, me).run();
}

export async function hearts(db: D1Database, id: string): Promise<number> {
  const sql = `SELECT count(*) AS n FROM taps WHERE telling_id=?1 AND kind='heart'`;
  return (await db.prepare(sql).bind(id).first<number>('n')) ?? 0;
}

/** Keeps the furthest they got. Only for what everyone may see: how a family watches is nobody's business. */
export async function watch(
  db: D1Database,
  me: string,
  id: string,
  { heard, followed }: Watched,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO watched (telling_id, person_id, heard, followed, at)
       SELECT t.id, ?2, min(t.ms, ?3),
         ?4 AND EXISTS (SELECT 1 FROM follows f WHERE f.person_id=?2 AND f.teller_id=t.person_id), ?5
       FROM tellings t WHERE t.id=?1 AND t.public=1 AND t.person_id<>?2
       ON CONFLICT DO UPDATE SET heard=max(heard, excluded.heard), followed=max(followed, excluded.followed)`,
    )
    .bind(id, me, heard, Number(followed), Date.now())
    .run();
}

/**
 * Hides the telling until the owner looks. One they have already approved stays up.
 * False when this person's 3 reports for today are used up.
 */
export async function report(db: D1Database, me: string, id: string): Promise<boolean> {
  const counted = await db
    .prepare(
      `INSERT INTO taps (telling_id, person_id, kind, created_at) SELECT ?1, ?2, 'report', ?3
       WHERE (SELECT count(*) FROM taps WHERE person_id=?2 AND kind='report' AND created_at>=?4)<3
       ON CONFLICT DO UPDATE SET created_at=created_at RETURNING kind`,
    )
    .bind(id, me, Date.now(), startOfToday())
    .first();
  if (!counted) return false;
  // 'held' only hides from the feed. A family still sees it, so for them it has to be 'removed'.
  await db
    .prepare(
      `UPDATE tellings SET review=CASE audience WHEN 'family' THEN 'removed' ELSE 'held' END
       WHERE id=?1 AND review IN ('held','passed')`,
    )
    .bind(id)
    .run();
  return true;
}
