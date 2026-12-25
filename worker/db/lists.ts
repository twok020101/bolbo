import type { Audience, MyTelling, Review } from '../../shared/api.ts';
import { ids, SEE } from './common.ts';

/** The tellings on a screen, with everything shown around them. */

const FEED = `WITH c AS (SELECT t.id, t.shared_at,
    (SELECT count(*) FROM taps h WHERE h.telling_id=t.id AND h.kind='heart') AS hearts
  FROM tellings t WHERE t.public=1 AND t.part=1),
r AS (SELECT id, row_number() OVER (ORDER BY hearts DESC, shared_at DESC, id) AS top,
             row_number() OVER (ORDER BY shared_at DESC, id) AS new FROM c)
SELECT * FROM r WHERE top<=200 OR new<=200`;

/** A telling with everything a screen shows around it. The numbers 0 and 1 mean no and yes. */
export type Card = {
  id: string;
  person_id: string;
  name: string;
  audience: Audience;
  review: Review;
  followed: number;
  hearts: number;
  hearted: number;
  asked: number;
  next: string | null;
};

/** Those of these tellings that `me` may see, in any order. */
export async function cards(db: D1Database, me: string, ids: string[]): Promise<Card[]> {
  const tapped = (kind: string) =>
    `EXISTS (SELECT 1 FROM taps x WHERE x.telling_id=o.id AND x.kind='${kind}' AND x.person_id=?1)`;
  const { results } = await db
    .prepare(
      `WITH o AS (SELECT t.* FROM tellings t WHERE t.id IN (SELECT value FROM json_each(?2)) AND ${SEE})
       SELECT o.id, o.person_id, coalesce(p.name,'') AS name, o.audience, o.review,
         EXISTS (SELECT 1 FROM follows f WHERE f.person_id=?1 AND f.teller_id=o.person_id) AS followed,
         (SELECT count(*) FROM taps x WHERE x.telling_id=o.id AND x.kind='heart') AS hearts,
         ${tapped('heart')} AS hearted, ${tapped('ask')} AS asked,
         (SELECT t.id FROM tellings t WHERE t.person_id=o.person_id AND t.story=o.story AND t.part=o.part+1
            AND t.reply_to IS NULL AND t.ms IS NOT NULL AND ${SEE} ORDER BY t.shared_at DESC LIMIT 1) AS next
       FROM o JOIN people p ON p.id=o.person_id`,
    )
    .bind(me, JSON.stringify(ids))
    .all<Card>();
  return results;
}

type MyRow = Omit<MyTelling, 'fan' | 'replyTo'> & { fan: string | null; replyTo: string | null };

/** Everything they finished, newest first, with who liked it and how many are waiting for more. */
export async function myTellings(db: D1Database, me: string): Promise<MyTelling[]> {
  const count = (kind: string) =>
    `(SELECT count(*) FROM taps x WHERE x.telling_id=t.id AND x.kind='${kind}')`;
  const { results } = await db
    .prepare(
      `SELECT t.id, t.story, t.part, t.audience, t.review, t.reply_to AS replyTo,
         coalesce(t.shared_at, t.created_at) AS at, ${count('heart')} AS hearts, ${count('ask')} AS asks,
         (SELECT p.name FROM taps x JOIN people p ON p.id=x.person_id
          WHERE x.telling_id=t.id AND x.kind='heart' AND p.name IS NOT NULL
          ORDER BY x.created_at DESC LIMIT 1) AS fan
       FROM tellings t WHERE t.person_id=?1 AND t.ms IS NOT NULL ORDER BY at DESC`,
    )
    .bind(me)
    .all<MyRow>();
  return results.map((row) => ({ ...row, fan: row.fan ?? undefined, replyTo: row.replyTo ?? undefined }));
}

/** Places by hearts and by age, both starting at 1. */
export type Ranked = { id: string; top: number; new: number };

/** Every public Part 1, and what this person has seen: we only know of those they told or tapped something on. */
export async function feedRows(db: D1Database, me: string): Promise<{ rows: Ranked[]; seen: Set<string> }> {
  const [ranked, seen] = await db.batch<Ranked>([
    db.prepare(FEED),
    db
      .prepare(
        'SELECT telling_id AS id FROM taps WHERE person_id=?1 UNION SELECT id FROM tellings WHERE person_id=?1',
      )
      .bind(me),
  ]);
  return { rows: ranked?.results ?? [], seen: new Set(seen?.results.map((row) => row.id)) };
}

/** Next parts from people they follow, without those they have tapped anything on. Newest first. */
export const followedParts = (db: D1Database, me: string) =>
  ids(
    db
      .prepare(
        `SELECT t.id FROM follows f JOIN tellings t ON t.person_id=f.teller_id
         WHERE f.person_id=?1 AND t.public=1 AND t.part>1
           AND NOT EXISTS (SELECT 1 FROM taps x WHERE x.telling_id=t.id AND x.person_id=?1)
         ORDER BY t.shared_at DESC LIMIT 200`,
      )
      .bind(me),
  );

export const publicTellingsOf = (db: D1Database, person: string) =>
  ids(
    db
      .prepare('SELECT id FROM tellings WHERE person_id=?1 AND public=1 ORDER BY shared_at DESC LIMIT 30')
      .bind(person),
  );
