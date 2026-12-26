import type { Audience } from '../../shared/api.ts';
import { holdForBook } from './books.ts';
import { ID_LIST, ids, SEE, type TellingRow } from './common.ts';

/** One telling, from its first piece until it is deleted. */

const SHARE = `UPDATE tellings SET audience=?3, shared_at=coalesce(shared_at,?5),
  review=CASE WHEN review IN ('approved','removed')
    OR EXISTS (SELECT 1 FROM taps r WHERE r.telling_id=tellings.id AND r.kind='report') THEN review ELSE ?4 END
WHERE id=?2 AND person_id=?1 AND ms IS NOT NULL AND ?3 IN ('family','everyone')
  AND NOT (?3='everyone' AND (audience='family' OR reply_to IS NOT NULL)) RETURNING id`;

/** Null unless `me` may see it. Every read of a telling starts here. */
export async function visible(db: D1Database, me: string, id: string): Promise<TellingRow | null> {
  return db.prepare(`SELECT * FROM tellings t WHERE t.id=?2 AND ${SEE}`).bind(me, id).first<TellingRow>();
}

/** Null unless it is the voice of `me`. Every write to a telling starts here. */
export async function owned(db: D1Database, me: string, id: string): Promise<TellingRow | null> {
  return db.prepare('SELECT * FROM tellings WHERE id=?2 AND person_id=?1').bind(me, id).first<TellingRow>();
}

/** As it is now, for a step that takes a while. */
export const rowOf = (db: D1Database, id: string) =>
  db.prepare('SELECT * FROM tellings WHERE id=?1').bind(id).first<TellingRow>();

export type NewTelling = Pick<
  TellingRow,
  'id' | 'person_id' | 'reply_to' | 'space_id' | 'story' | 'part' | 'consent'
>;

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

/** This person's other tellings of the same story, newest first. A few are enough: one of them has the characters. */
export const earlierTellings = (db: D1Database, { id, person_id, story }: TellingRow) =>
  ids(
    db
      .prepare(
        `SELECT id FROM tellings WHERE person_id=?1 AND story=?2 AND reply_to IS NULL AND id<>?3
         ORDER BY created_at DESC LIMIT 5`,
      )
      .bind(person_id, story, id),
  );

/** The voice is there, so the telling is finished and can be shared. */
export async function finishTelling(db: D1Database, id: string, ms: number): Promise<void> {
  await db.prepare('UPDATE tellings SET ms=coalesce(ms,?2) WHERE id=?1').bind(id, ms).run();
}

/**
 * Changes nothing when it isn't finished, or when it would make a family telling public. One of an uploaded book that
 * isn't approved yet stays 'held'.
 */
export async function share(
  db: D1Database,
  me: string,
  id: string,
  audience: Exclude<Audience, 'me'>,
  review: 'passed' | 'held',
): Promise<void> {
  await db.batch([db.prepare(SHARE).bind(me, id, audience, review, Date.now()), holdForBook(db, id)]);
}

/** `version` of the words they agreed to, or 0 when they take it back. */
export async function allowLikeness(db: D1Database, id: string, version: number): Promise<void> {
  await db.prepare('UPDATE tellings SET likeness=?2 WHERE id=?1').bind(id, version).run();
}

/** What a preview outside the app may say. Null unless everyone may see the telling. `title` is of an uploaded book. */
export async function publicTelling(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT coalesce(p.name,'') AS name, t.story, t.part, b.title
       FROM tellings t JOIN people p ON p.id=t.person_id LEFT JOIN books b ON b.id=t.story
       WHERE t.id=?1 AND t.public=1`,
    )
    .bind(id)
    .first<{ name: string; story: string; part: number; title: string | null }>();
}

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

/** All that `me` told, and what their family answered. */
export const tellingsAround = (db: D1Database, me: string) =>
  ids(db.prepare('SELECT id FROM tellings WHERE person_id=?1 OR space_id=?1').bind(me));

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
