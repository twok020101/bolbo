import type { AdminPage, PotSize, PotState } from '../shared/admin.ts';
import type { Audience, MyTelling, Review, Teller } from '../shared/api.ts';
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
  /** 1 when anyone may see it. */
  public: number;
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

const SHARE = `UPDATE tellings SET audience=?3, shared_at=coalesce(shared_at,?5),
  review=CASE WHEN review IN ('approved','removed')
    OR EXISTS (SELECT 1 FROM taps r WHERE r.telling_id=tellings.id AND r.kind='report') THEN review ELSE ?4 END
WHERE id=?2 AND person_id=?1 AND ms IS NOT NULL AND ?3 IN ('family','everyone')
  AND NOT (?3='everyone' AND (audience='family' OR reply_to IS NOT NULL)) RETURNING id`;

const OPEN_LINK = `INSERT INTO members SELECT id, ?1 FROM people WHERE family_token=?2 AND id<>?1
  AND ((SELECT count(*) FROM members WHERE teller_id=people.id)<60
    OR EXISTS (SELECT 1 FROM members WHERE teller_id=people.id AND person_id=?1))
ON CONFLICT DO UPDATE SET person_id=person_id RETURNING teller_id`;

const FEED = `WITH c AS (SELECT t.id, t.shared_at,
    (SELECT count(*) FROM taps h WHERE h.telling_id=t.id AND h.kind='heart') AS hearts
  FROM tellings t WHERE t.public=1 AND t.part=1),
r AS (SELECT id, row_number() OVER (ORDER BY hearts DESC, shared_at DESC, id) AS top,
             row_number() OVER (ORDER BY shared_at DESC, id) AS new FROM c)
SELECT * FROM r WHERE top<=200 OR new<=200`;

/** Days start at midnight in India. */
export const today = (now = Date.now()) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
const startOfToday = () => Date.parse(`${today()}T00:00:00+05:30`);

/** SQLite has no lists, so a list of ids goes in as JSON. */
const ID_LIST = 'SELECT value FROM json_each(?1)';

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

export async function rename(db: D1Database, me: string, name: string): Promise<void> {
  await db.prepare('UPDATE people SET name=?2 WHERE id=?1').bind(me, name).run();
}

/** Decides whose money their tellings spend. The owner stays on the testing pot. */
export async function moveToPot(db: D1Database, me: string, pot: Pot): Promise<void> {
  await db.prepare(`UPDATE people SET pot=?2 WHERE id=?1 AND pot<>'testing'`).bind(me, pot).run();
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

/** Null unless `me` may see something they told. Otherwise even their name stays private. */
export async function teller(db: D1Database, me: string, id: string) {
  return db
    .prepare(
      `SELECT p.id, coalesce(p.name,'') AS name,
         EXISTS (SELECT 1 FROM follows f WHERE f.person_id=?1 AND f.teller_id=p.id) AS followed
       FROM people p WHERE p.id=?2 AND EXISTS (SELECT 1 FROM tellings t WHERE t.person_id=p.id AND ${SEE})`,
    )
    .bind(me, id)
    .first<Teller & { followed: number }>();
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

/** Changes nothing when it isn't finished, or when it would make a family telling public. */
export async function share(
  db: D1Database,
  me: string,
  id: string,
  audience: Exclude<Audience, 'me'>,
  review: 'passed' | 'held',
): Promise<void> {
  await db.prepare(SHARE).bind(me, id, audience, review, Date.now()).run();
}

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

/** What a preview outside the app may say. Null unless everyone may see the telling. */
export async function publicTelling(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT coalesce(p.name,'') AS name, t.story, t.part
       FROM tellings t JOIN people p ON p.id=t.person_id WHERE t.id=?1 AND t.public=1`,
    )
    .bind(id)
    .first<{ name: string; story: string; part: number }>();
}

/* Lists of tellings */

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

const ids = async (query: D1PreparedStatement) =>
  (await query.all<{ id: string }>()).results.map((row) => row.id);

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

/* Family */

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

/* Deleting */

/** The telling and the answers to it, if `me` may delete it: their own voice, or an answer to their telling. */
export const deletable = (db: D1Database, me: string, id: string) =>
  ids(
    db
      .prepare(
        `SELECT id FROM tellings WHERE (id=?2 OR reply_to=?2)
         AND EXISTS (SELECT 1 FROM tellings t WHERE t.id=?2 AND (t.person_id=?1 OR t.space_id=?1))`,
      )
      .bind(me, id),
  );

/** At most 100, so that one run of the clean-up stays short. */
export const neverShared = (db: D1Database, before: number) =>
  ids(db.prepare(`SELECT id FROM tellings WHERE audience='me' AND created_at<?1 LIMIT 100`).bind(before));

export async function hideTellings(db: D1Database, tellings: string[]): Promise<void> {
  await db
    .prepare(`UPDATE tellings SET audience='me' WHERE id IN (${ID_LIST})`)
    .bind(JSON.stringify(tellings))
    .run();
}

/** Answers, taps and jobs go with their telling. A nickname goes with the last telling it was on. */
export async function dropTellings(db: D1Database, tellings: string[]): Promise<void> {
  const list = JSON.stringify(tellings);
  await db.batch([
    db
      .prepare(
        `UPDATE people SET name=NULL WHERE id IN (SELECT person_id FROM tellings WHERE id IN (${ID_LIST}))
         AND NOT EXISTS (SELECT 1 FROM tellings t WHERE t.person_id=people.id AND t.id NOT IN (${ID_LIST}))`,
      )
      .bind(list),
    db.prepare(`DELETE FROM tellings WHERE id IN (${ID_LIST})`).bind(list),
  ]);
}

/** Those of these ids that belong to no telling. */
export const withoutRow = (db: D1Database, tellings: string[]) =>
  ids(
    db
      .prepare(`SELECT value AS id FROM json_each(?1) WHERE value NOT IN (SELECT id FROM tellings)`)
      .bind(JSON.stringify(tellings)),
  );

/* The owner */

/** What the owner may look at: posts for everyone, and whatever is hidden. Never a family telling that nobody reported. */
const LOOK = `(t.audience='everyone' OR t.review='removed')`;

export type PostRow = Omit<AdminPage['posts'][number], 'words'>;

/** Waiting ones first, then reported ones, then the newest. */
export async function posts(db: D1Database): Promise<PostRow[]> {
  const { results } = await db
    .prepare(
      `SELECT t.id, coalesce(p.name,'') AS name, t.story, t.part, t.audience, t.review, t.shared_at AS at,
         (SELECT count(*) FROM taps x WHERE x.telling_id=t.id AND x.kind='report') AS reports
       FROM tellings t JOIN people p ON p.id=t.person_id WHERE ${LOOK}
       ORDER BY t.review='held' DESC, reports DESC, t.shared_at DESC LIMIT 50`,
    )
    .all<PostRow>();
  return results;
}

export async function mayLook(db: D1Database, id: string): Promise<boolean> {
  return (await db.prepare(`SELECT 1 FROM tellings t WHERE t.id=?1 AND ${LOOK}`).bind(id).first()) !== null;
}

/** False when it isn't one that the owner may look at. */
export async function decide(db: D1Database, id: string, review: 'approved' | 'removed'): Promise<boolean> {
  const sql = `UPDATE tellings AS t SET review=?2 WHERE t.id=?1 AND ${LOOK} RETURNING id`;
  return (await db.prepare(sql).bind(id, review).first()) !== null;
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
