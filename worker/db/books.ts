import type { AdminPage } from '../../shared/admin.ts';
import type { MyBook, Refusal } from '../../shared/api.ts';
import { BOOKS_EACH } from '../../shared/upload.ts';
import { ID_LIST, ids, today } from './common.ts';

/** The books that people uploaded. Those on the shelf are files, and have no row. */

/** All of them together would then take at most 3 GB, of the 10 that cost nothing. */
const BOOKS_IN_ALL = 300;

/** Nobody else can open an uploaded book. Every read of one, and every write to it, starts here. */
export async function ownsBook(db: D1Database, me: string, id: string): Promise<boolean> {
  const sql = 'SELECT 1 FROM books WHERE id=?2 AND person_id=?1 AND gone=0';
  return (await db.prepare(sql).bind(me, id).first()) !== null;
}

export type NewRow = Omit<MyBook, 'state' | 'at'>;

const MINE = `SELECT id, title, author, lang, words, state, created_at AS at FROM books
  WHERE person_id=?1 AND gone=0`;

/** Adds it once: the same id again gives the book that is there. Otherwise it says why there is no room for it. */
export async function addBook(db: D1Database, me: string, book: NewRow): Promise<MyBook | Refusal> {
  const { id, title, author, lang, words } = book;
  const [, mine, others] = await db.batch([
    db
      .prepare(
        `INSERT INTO books (id, person_id, title, author, lang, words, created_at) SELECT ?1,?2,?3,?4,?5,?6,?7
         WHERE (SELECT count(*) FROM books WHERE person_id=?2 AND gone=0)<?8
           AND (SELECT count(*) FROM books WHERE gone=0)<?9
         ON CONFLICT DO NOTHING`,
      )
      .bind(id, me, title, author, lang, words, Date.now(), BOOKS_EACH, BOOKS_IN_ALL),
    db.prepare(MINE).bind(me),
    // Someone else's, or one that was deleted.
    db.prepare('SELECT 1 FROM books WHERE id=?1').bind(id),
  ]);
  const books = (mine?.results ?? []) as MyBook[];
  const added = books.find((one) => one.id === id);
  if (added) return added;
  if (others?.results.length) return 'gone';
  return books.length >= BOOKS_EACH ? 'books' : 'full';
}

/** Every chapter is there, so the owner of Bolbo can look at it. */
export async function finishBook(db: D1Database, id: string): Promise<void> {
  await db.prepare(`UPDATE books SET state='waiting' WHERE id=?1 AND state='sending'`).bind(id).run();
}

/** Newest first. */
export async function myBooks(db: D1Database, me: string): Promise<MyBook[]> {
  const { results } = await db.prepare(`${MINE} ORDER BY created_at DESC`).bind(me).all<MyBook>();
  return results;
}

/** Nobody can open them from this moment. Their files and rows go next. */
export async function hideBooks(db: D1Database, books: string[]): Promise<void> {
  await db.prepare(`UPDATE books SET gone=1 WHERE id IN (${ID_LIST})`).bind(JSON.stringify(books)).run();
}

/** What is left of hidden books. The row of one that was told stays, because its title is on those videos. */
export async function dropBooks(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM book_jobs WHERE book_id IN (SELECT id FROM books WHERE gone=1)'),
    db.prepare(
      'DELETE FROM books WHERE gone=1 AND NOT EXISTS (SELECT 1 FROM tellings t WHERE t.story=books.id)',
    ),
  ]);
}

/**
 * At most 100 that nobody will miss: chapters stopped arriving before `unfinished` and nothing of it was told, or their
 * owner came before `owner`, and has lost the cookie since.
 */
export const forgottenBooks = (db: D1Database, before: { unfinished: number; owner: number }) =>
  ids(
    db
      .prepare(
        `SELECT b.id FROM books b JOIN people p ON p.id=b.person_id WHERE b.gone=0
         AND ((b.state='sending' AND b.created_at<?1 AND NOT EXISTS (SELECT 1 FROM tellings t WHERE t.story=b.id))
           OR p.created_at<?2) LIMIT 100`,
      )
      .bind(before.unfinished, before.owner),
  );

/** A turn of a talk is never asked for again, so nobody needs to know that it was paid. */
export const dropTalks = (db: D1Database) =>
  db.prepare(`DELETE FROM book_jobs WHERE step LIKE 'talk-%' AND day<?1`).bind(today()).run();

/** Those of these ids whose book is deleted. */
export const withoutBook = (db: D1Database, books: string[]) =>
  ids(
    db
      .prepare('SELECT value AS id FROM json_each(?1) WHERE value NOT IN (SELECT id FROM books WHERE gone=0)')
      .bind(JSON.stringify(books)),
  );

/**
 * Takes back what everyone could see while the book isn't approved. `waits` means that nothing else is in the way.
 * ?1 is the id of one telling, or of a book. A report or the owner may be in the way too: those stay as they are.
 */
const HOLD = (which: 'id' | 'story', books = '') => `UPDATE tellings SET review='held', waits=1
WHERE ${which}=?1 AND audience='everyone' AND review IN ('passed','approved')
  AND EXISTS (SELECT 1 FROM books b WHERE b.id=tellings.story AND b.state<>'approved' ${books})`;

const RELEASE = `UPDATE tellings SET review='passed', waits=0 WHERE story=?1 AND review='held' AND waits=1`;

/** Goes into the same batch as anything that lets everyone see a telling. It changes nothing for a book on the shelf. */
export const holdForBook = (db: D1Database, telling: string) => db.prepare(HOLD('id')).bind(telling);

/** The owner approved this telling itself. When its book is deleted there is nothing left to wait for. */
export const holdUnlessGone = (db: D1Database, telling: string) =>
  db.prepare(HOLD('id', 'AND b.gone=0')).bind(telling);

/** Approving a book shows all its videos that wait only for this, and refusing it hides them. False when it's gone. */
export async function decideBook(db: D1Database, id: string, state: 'approved' | 'refused') {
  const [decided] = await db.batch([
    db
      .prepare(`UPDATE books SET state=?2 WHERE id=?1 AND gone=0 AND state<>'sending' RETURNING id`)
      .bind(id, state),
    db.prepare(HOLD('story')).bind(id),
    ...(state === 'approved' ? [db.prepare(RELEASE).bind(id)] : []),
  ]);
  return decided?.results.length === 1;
}

/** What the owner of Bolbo decides about: those that wait first, then the newest. */
export async function booksToJudge(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT b.id, b.title, b.author, b.lang, b.words, b.state, b.created_at AS at, coalesce(p.name,'') AS name,
         (SELECT count(*) FROM tellings t WHERE t.story=b.id AND t.review='held' AND t.waits=1) AS videos
       FROM books b JOIN people p ON p.id=b.person_id WHERE b.gone=0 AND b.state<>'sending'
       ORDER BY b.state='waiting' DESC, b.created_at DESC LIMIT 20`,
    )
    .all<Omit<AdminPage['books'][number], 'start'>>();
  return results;
}
