import type { Audience, MyTelling, Review } from '../../shared/api.ts';
import { ids, SEE } from './common.ts';

/** The tellings on a screen, with everything shown around them. */

/**
 * Does ?1 know the section that t tells: did they tell it, or tap something on it? We know of nothing else they did.
 * If its teller has told that section twice, either counts for both.
 */
const SEEN = `(t.person_id=?1 OR (t.person_id, t.story, t.part) IN (
  SELECT s.person_id, s.story, s.part FROM taps x JOIN tellings s ON s.id=x.telling_id WHERE x.person_id=?1))`;

/** One telling for each teller and book: the earliest section that ?1 hasn't seen, or just the earliest. */
const FEED = `WITH p AS (SELECT t.id, t.person_id, t.story, t.part, t.shared_at, ${SEEN} AS seen
  FROM tellings t WHERE t.public=1),
f AS (SELECT id, shared_at, seen,
    row_number() OVER (PARTITION BY person_id, story ORDER BY seen, part, shared_at DESC, id) AS place FROM p),
c AS (SELECT id, shared_at, seen,
    (SELECT count(*) FROM taps h WHERE h.telling_id=f.id AND h.kind='heart') AS hearts FROM f WHERE place=1),
r AS (SELECT id, seen, row_number() OVER (ORDER BY hearts DESC, shared_at DESC, id) AS top,
                   row_number() OVER (ORDER BY shared_at DESC, id) AS new FROM c)
SELECT * FROM r WHERE top<=200 OR new<=200`;

/**
 * What comes next from the people that ?1 follows, again one for each teller and book. The first section that a teller
 * told everyone isn't the next of anything.
 */
const FOLLOWED = `WITH n AS (SELECT t.id, t.shared_at,
    row_number() OVER (PARTITION BY t.person_id, t.story ORDER BY t.part, t.shared_at DESC, t.id) AS place
  FROM follows f JOIN tellings t ON t.person_id=f.teller_id
  WHERE f.person_id=?1 AND t.public=1 AND NOT ${SEEN}
    AND EXISTS (SELECT 1 FROM tellings e
      WHERE e.person_id=t.person_id AND e.story=t.story AND e.part<t.part AND e.public=1))
SELECT id FROM n WHERE place=1 ORDER BY shared_at DESC LIMIT 200`;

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
  /** The earliest later section by the same teller, and its number. Not always the very next one. */
  next: string | null;
  next_part: number | null;
  /** 1 when this is an uploaded book that `me` can open. */
  opens: number;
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
         n.id AS next, n.part AS next_part,
         EXISTS (SELECT 1 FROM books b WHERE b.id=o.story AND b.person_id=?1 AND b.gone=0) AS opens
       FROM o JOIN people p ON p.id=o.person_id LEFT JOIN tellings n ON n.id=(SELECT t.id FROM tellings t
         WHERE t.person_id=o.person_id AND t.story=o.story AND t.part>o.part AND t.reply_to IS NULL
           AND t.ms IS NOT NULL AND ${SEE} ORDER BY t.part, t.shared_at DESC LIMIT 1)`,
    )
    .bind(me, JSON.stringify(ids))
    .all<Card>();
  return results;
}

type MyRow = Omit<MyTelling, 'title' | 'fan' | 'replyTo'> &
  Record<'title' | 'fan' | 'replyTo', string | null>;

/** Everything they finished, newest first, with who liked it and how many are waiting for more. */
export async function myTellings(db: D1Database, me: string): Promise<MyTelling[]> {
  const count = (kind: string) =>
    `(SELECT count(*) FROM taps x WHERE x.telling_id=t.id AND x.kind='${kind}')`;
  const { results } = await db
    .prepare(
      `SELECT t.id, t.story, t.part, b.title, t.audience, t.review, t.reply_to AS replyTo,
         coalesce(t.shared_at, t.created_at) AS at, ${count('heart')} AS hearts, ${count('ask')} AS asks,
         (SELECT p.name FROM taps x JOIN people p ON p.id=x.person_id
          WHERE x.telling_id=t.id AND x.kind='heart' AND p.name IS NOT NULL
          ORDER BY x.created_at DESC LIMIT 1) AS fan
       FROM tellings t LEFT JOIN books b ON b.id=t.story
       WHERE t.person_id=?1 AND t.ms IS NOT NULL ORDER BY at DESC`,
    )
    .bind(me)
    .all<MyRow>();
  return results.map(({ title, fan, replyTo, ...row }) => ({
    ...row,
    title: title ?? undefined,
    fan: fan ?? undefined,
    replyTo: replyTo ?? undefined,
  }));
}

/** Places by hearts and by age, both starting at 1. `seen` is 1 when this person knows it already. */
export type Ranked = { id: string; seen: number; top: number; new: number };

/** What the feed holds for this person, or for someone unknown when `me` is ''. */
export const feedRows = async (db: D1Database, me: string): Promise<Ranked[]> =>
  (await db.prepare(FEED).bind(me).all<Ranked>()).results;

/** Newest first. */
export const followedParts = (db: D1Database, me: string) => ids(db.prepare(FOLLOWED).bind(me));

export const publicTellingsOf = (db: D1Database, person: string) =>
  ids(
    db
      .prepare('SELECT id FROM tellings WHERE person_id=?1 AND public=1 ORDER BY shared_at DESC LIMIT 30')
      .bind(person),
  );
