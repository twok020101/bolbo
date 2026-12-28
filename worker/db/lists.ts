import type { Audience, MyTelling, Review } from '../../shared/api.ts';
import type { Reel } from '../trending.ts';
import { ids, SEE } from './common.ts';

/** The tellings on a screen, with everything shown around them. */

/**
 * Does ?1 know the section that t tells: did they tell it, watch it, or tap something on it? If its teller has told that
 * section twice, either counts for both.
 */
const SEEN = `(t.person_id=?1 OR (t.person_id, t.story, t.part) IN (
  SELECT s.person_id, s.story, s.part FROM tellings s JOIN (
    SELECT telling_id FROM taps WHERE person_id=?1 UNION SELECT telling_id FROM watched WHERE person_id=?1
  ) k ON k.telling_id=s.id))`;

/**
 * Everything the feed can hold for ?1, at ?2. Whoever left within 3 seconds gives nothing. Everyone else gives a part
 * of a point for what they heard, 1 for the end, 2 for a heart, 3 for following, and 3 for opening the next page.
 */
const FEED = `WITH r AS (SELECT t.id, t.person_id, t.story, t.part, t.ms, t.shared_at, ${SEEN} AS seen
  FROM tellings t WHERE t.public=1
    AND NOT EXISTS (SELECT 1 FROM taps x WHERE x.telling_id=t.id AND x.person_id=?1 AND x.kind='report')
  ORDER BY t.shared_at DESC LIMIT 500),
v AS (SELECT w.telling_id AS id, 1/(1+max(0, ?2-w.at)/86400000.0) AS weight,
    w.heard>=3000 AS stayed, CASE WHEN w.heard<3000 THEN 0 ELSE w.heard*1.0/r.ms + (w.heard>=0.85*r.ms) + 3*w.followed
      + (SELECT coalesce(sum(CASE x.kind WHEN 'heart' THEN 2 WHEN 'ask' THEN 3 ELSE 0 END), 0) FROM taps x
         WHERE x.telling_id=w.telling_id AND x.person_id=w.person_id) END AS points
  FROM r JOIN watched w ON w.telling_id=r.id),
s AS (SELECT id, count(*) AS viewers, sum(weight) AS weight, sum(weight*stayed) AS stayed,
    sum(weight*points) AS points FROM v GROUP BY id)
SELECT r.id, r.person_id AS teller, r.story, r.part, r.shared_at AS at, r.seen,
  EXISTS (SELECT 1 FROM follows f WHERE f.person_id=?1 AND f.teller_id=r.person_id) AS followed,
  coalesce(s.viewers, 0) AS viewers, coalesce(s.weight, 0) AS weight,
  coalesce(s.stayed, 0) AS stayed, coalesce(s.points, 0) AS points
FROM r LEFT JOIN s ON s.id=r.id`;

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
  /** 1 for one of our AI storytellers. */
  ai: number;
  audience: Audience;
  review: Review;
  followed: number;
  hearts: number;
  hearted: number;
  asked: number;
  /** The earliest later section by the same teller, and its number. Not always the very next one. */
  next: string | null;
  next_part: number | null;
  /** All parts of this book that its teller told everyone, as JSON. */
  told: string;
  /** 1 when this is an uploaded book that `me` can open. */
  opens: number;
  consent: number;
  likeness: number;
};

/** Those of these tellings that `me` may see, in any order. */
export async function cards(db: D1Database, me: string, ids: string[]): Promise<Card[]> {
  const tapped = (kind: string) =>
    `EXISTS (SELECT 1 FROM taps x WHERE x.telling_id=o.id AND x.kind='${kind}' AND x.person_id=?1)`;
  const { results } = await db
    .prepare(
      `WITH o AS (SELECT t.* FROM tellings t WHERE t.id IN (SELECT value FROM json_each(?2)) AND ${SEE})
       SELECT o.id, o.person_id, coalesce(p.name,'') AS name, p.ai IS NOT NULL AS ai, o.audience, o.review, o.consent, o.likeness,
         EXISTS (SELECT 1 FROM follows f WHERE f.person_id=?1 AND f.teller_id=o.person_id) AS followed,
         (SELECT count(*) FROM taps x WHERE x.telling_id=o.id AND x.kind='heart') AS hearts,
         ${tapped('heart')} AS hearted, ${tapped('ask')} AS asked,
         n.id AS next, n.part AS next_part,
         (SELECT json_group_array(DISTINCT x.part) FROM tellings x
          WHERE x.person_id=o.person_id AND x.story=o.story AND x.public=1 AND x.ms IS NOT NULL) AS told,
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

/** For someone unknown `me` is ''. */
export const feedRows = async (db: D1Database, me: string): Promise<Reel[]> =>
  (await db.prepare(FEED).bind(me, Date.now()).all<Reel>()).results;

/** Newest first. */
export const followedParts = (db: D1Database, me: string) => ids(db.prepare(FOLLOWED).bind(me));

export const publicTellingsOf = (db: D1Database, person: string) =>
  ids(
    db
      .prepare('SELECT id FROM tellings WHERE person_id=?1 AND public=1 ORDER BY shared_at DESC LIMIT 30')
      .bind(person),
  );

/** Everything of one book that they told everyone. When they told a part twice, the newest comes first. */
export const publicPartsOf = async (db: D1Database, person: string, story: string) =>
  (
    await db
      .prepare(
        `SELECT id, part FROM tellings WHERE person_id=?1 AND story=?2 AND public=1 AND ms IS NOT NULL
         ORDER BY part, shared_at DESC`,
      )
      .bind(person, story)
      .all<{ id: string; part: number }>()
  ).results;

export type ToldBook = { id: string; name: string; ai: number; story: string; told: string };

/** Who told everyone more than one part of a book, those that were liked most first. `told` is JSON. */
export const toldBooks = async (db: D1Database) =>
  (
    await db
      .prepare(
        `SELECT p.id, coalesce(p.name,'') AS name, p.ai IS NOT NULL AS ai, t.story,
           json_group_array(DISTINCT t.part) AS told
         FROM tellings t JOIN people p ON p.id=t.person_id
           LEFT JOIN (SELECT telling_id, count(*) AS n FROM taps WHERE kind='heart' GROUP BY telling_id) h
             ON h.telling_id=t.id
         WHERE t.public=1 AND t.ms IS NOT NULL
         GROUP BY t.person_id, t.story HAVING count(DISTINCT t.part)>1
         ORDER BY coalesce(sum(h.n),0) DESC, max(t.shared_at) DESC LIMIT 30`,
      )
      .all<ToldBook>()
  ).results;
