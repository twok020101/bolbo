import type { Met } from '../../shared/api.ts';
import { type Block, type Book, chapterOf, type Section, sectionOf } from '../../shared/book.ts';
import { guestsAt } from '../../shared/guests.ts';
import { paragraphsOf } from '../../shared/sections.ts';
import type { Guest } from '../../shared/story.ts';
import { isUpload } from '../../shared/upload.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import type { BookWork } from '../paid/index.ts';
import { Refused } from '../refused.ts';
import { guestsOf, loadChapter } from '../stories.ts';
import { type AskPrism, guestsIn } from './describe.ts';
import { asksPrism } from './meet.ts';
import { hasMadeUpPeople } from './prepare.ts';
import { askAbout, check, kindOf, peopleFor, startOf, watched } from './tellable.ts';

/**
 * Who can be talked with after a section. On the shelf we chose them. In a book that someone brought, Sarvam finds them
 * the first time that somebody asks, and they are the same from then on.
 */

export async function guestsFor(work: BookWork, book: Book, n: number): Promise<Guest[]> {
  if (!isUpload(book.id)) return guestsAt(guestsOf(book.id), n);
  const before = await readBookFile(work.env.MEDIA, book.id, `guests-${n}`);
  if (before) return before;
  const section = sectionOf(book, n);
  const chapter = section && (await loadChapter(work.env, book.id, chapterOf(n)));
  return chapter ? findGuests(work, book, section, chapter.blocks) : [];
}

/** For the phone. Undefined when there is no such section, or its chapter hasn't arrived. */
export async function whoIsThere(work: BookWork, book: Book, n: number): Promise<Met | undefined> {
  if (!sectionOf(book, n) || !(await loadChapter(work.env, book.id, chapterOf(n)))) return;
  const guests = (await guestsFor(work, book, n)).map(({ id, name, picture, h }) => ({
    id,
    name,
    picture,
    h,
  }));
  const sorted = guests.length ? null : await readBookFile(work.env.MEDIA, book.id, 'kind');
  return { guests, never: sorted !== null && !hasMadeUpPeople(sorted) };
}

/** `blocks` are those of its chapter. */
async function findGuests(work: BookWork, book: Book, section: Section, blocks: Block[]): Promise<Guest[]> {
  const { n } = section;
  const save = (guests: Guest[]) => saveBookFile(work.env.MEDIA, book.id, `guests-${n}`, guests);
  const text = startOf(paragraphsOf(book, section, blocks));
  if (text.length === 0) return save([]);

  const { asks, hasFailed } = watched(askAbout(work));
  const prism: AskPrism = (state, questions) =>
    asksPrism(work, `lived-${crypto.randomUUID()}`, state, questions).then((found) => {
      isLost ||= found === null;
      return found;
    });
  let isLost = false;
  // All at once, as someone is waiting.
  const [{ sorted }, checked, everyone] = await Promise.all([
    kindOf(work, asks, book, blocks),
    check(work, n, text),
    peopleFor(work, asks, chapterOf(n), blocks),
  ]);
  // Without a check nobody knows whether it is holy.
  if (!checked) throw new Refused('failed', 'not checked');
  const isFine = hasMadeUpPeople(sorted) && !checked.holy && !checked.harmful;
  const guests = isFine ? await guestsIn({ ask: asks, prism }, book.title.en, n, text, everyone) : [];
  // Nobody was found because nobody answered: whoever asks next tries again.
  if (!guests.length && (hasFailed() || isLost)) throw new Refused('failed', 'nobody found');
  return save(guests);
}
