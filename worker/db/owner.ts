import type { AdminPage } from '../../shared/admin.ts';
import { holdUnlessGone } from './books.ts';
import { startOfToday } from './common.ts';

/** What the owner sees and decides on the admin page. */

/** What the owner may look at: posts for everyone, and whatever is hidden. Never a family telling that nobody reported. */
const LOOK = `(t.audience='everyone' OR t.review='removed')`;

export type PostRow = Omit<AdminPage['posts'][number], 'words'>;

/** Waiting ones first, then reported ones, then the newest. Those that wait only for their book are counted there, as long as there is one. */
export async function posts(db: D1Database): Promise<PostRow[]> {
  const { results } = await db
    .prepare(
      `SELECT t.id, coalesce(p.name,'') AS name, coalesce(b.title, t.story) AS story, t.part, t.audience, t.review, t.shared_at AS at,
         (SELECT count(*) FROM taps x WHERE x.telling_id=t.id AND x.kind='report') AS reports
       FROM tellings t JOIN people p ON p.id=t.person_id LEFT JOIN books b ON b.id=t.story
       WHERE ${LOOK} AND NOT (t.review='held' AND t.waits=1 AND coalesce(b.gone,1)=0)
       ORDER BY t.review='held' DESC, reports DESC, t.shared_at DESC LIMIT 50`,
    )
    .all<PostRow>();
  return results;
}

export async function mayLook(db: D1Database, id: string): Promise<boolean> {
  return (await db.prepare(`SELECT 1 FROM tellings t WHERE t.id=?1 AND ${LOOK}`).bind(id).first()) !== null;
}

/** False when it isn't one that the owner may look at. An approved one still waits for its book, if that is new. */
export async function decide(db: D1Database, id: string, review: 'approved' | 'removed'): Promise<boolean> {
  const sql = `UPDATE tellings AS t SET review=?2 WHERE t.id=?1 AND ${LOOK} RETURNING id`;
  const [decided] = await db.batch([db.prepare(sql).bind(id, review), holdUnlessGone(db, id)]);
  return decided?.results.length === 1;
}

export async function countToday(db: D1Database): Promise<AdminPage['today']> {
  const taps = (kind: string) => `(SELECT count(*) FROM taps WHERE kind='${kind}' AND created_at>=?1)`;
  const counts = await db
    .prepare(
      `SELECT (SELECT count(*) FROM people WHERE created_at>=?1) AS people,
         (SELECT count(*) FROM tellings WHERE created_at>=?1 AND ms IS NOT NULL) AS finished,
         (SELECT count(*) FROM tellings WHERE shared_at>=?1) AS shared,
         ${taps('heart')} AS hearts, ${taps('ask')} AS asks, ${taps('report')} AS reports`,
    )
    .bind(startOfToday())
    .first<AdminPage['today']>();
  // Counting always gives one row, even when there is nothing to count.
  return counts as AdminPage['today'];
}
