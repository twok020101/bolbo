import type { NewBook, Prepared, Refusal } from '../../shared/api.ts';
import { type Book, chapterOf } from '../../shared/book.ts';
import { isUpload } from '../../shared/upload.ts';
import { ApiError, api } from '../api.ts';
import { newDelivery } from '../audio/deliver.ts';
import { asPerson } from '../person.ts';
import { newStore } from '../store.ts';
import { keep, keptIn } from './kept.ts';
import { keepForReading, ownBooks, ownChapter } from './library.ts';
import { meetSection } from './met.ts';

/**
 * A book of their own on our server. It gets there only after a yes: the list of its chapters, then the chapter that
 * is needed first, then the others. Both sides know the book by the same id, and the server says which chapters it has,
 * so whatever breaks off goes on from there, also when the app is opened again.
 */

/** They have said yes: our server has this book, or gets it now. It always has those on the shelf. */
export const isSent = ({ id }: Book): boolean => !isUpload(id) || keptIn(id).sent !== undefined;
export const agreeToSend = (book: Book): void => keep(book.id, { sent: 'some' });

/** The connection is lost while something is being sent. It goes on by itself. */
const offline = newStore(false);
export const useWaiting = offline.use;

type Sending = {
  /** Settles when the server has this chapter. */
  chapter(n: number): Promise<void>;
  /** Settles when nothing more will be sent. */
  stop(): Promise<void>;
};

/** Those that are on their way, by book. */
const sendings = new Map<string, Sending>();

/** Hardly anyone watches while a chapter is sent, so it is worth more tries than usual. */
const TRIES = 5;

/** `first` is the chapter that somebody waits for. */
function startSending(book: Book, first = 1): Sending {
  const stop = new AbortController();
  const deliver = newDelivery(stop.signal, offline.set);
  const sendList = () => deliver(() => asPerson(() => api.sendBook(listOf(book))));
  const list = sendList().catch(async (error) => {
    if (!isRefused(error, 'books')) throw error;
    await makeRoom();
    return sendList();
  });
  const chapters = new Map<number, Promise<void>>();

  async function sendOne(n: number): Promise<void> {
    if ((await list).has.includes(n)) return;
    const text = await ownChapter(book.id, n);
    if (!text) throw new ApiError('gone'); // they removed it in another tab
    await deliver(() => api.sendChapter(book.id, n, text), TRIES);
  }

  function chapter(n: number): Promise<void> {
    const known = chapters.get(n);
    if (known) return known;
    const sent = sendOne(n);
    chapters.set(n, sent);
    return sent;
  }

  async function sendAll(): Promise<void> {
    await chapter(first);
    for (const i of book.chapters.keys()) await chapter(i + 1);
    stop.signal.throwIfAborted();
    keep(book.id, { sent: 'all' });
  }

  const sending: Sending = {
    chapter,
    async stop() {
      stop.abort();
      sendings.delete(book.id);
      offline.set(false);
      await list.catch(() => undefined);
    },
  };
  sendings.set(book.id, sending);
  const isOver = () => sendings.get(book.id) === sending && sendings.delete(book.id);
  // After a refusal, the next tap or the next visit begins again.
  sendAll().then(isOver, isOver);
  return sending;
}

/**
 * A browser clears its storage now and then. Books that are gone from this phone still count on our server, and nobody
 * can open or remove them any more, so they make way.
 */
async function makeRoom(): Promise<void> {
  const here = new Set((await ownBooks()).map(({ id }) => id));
  for (const { id } of await api.myBooks()) if (!here.has(id)) await api.removeBook(id);
}

/** As our server wants it. Which sections can be told is for the server to say. */
const listOf = ({ id, title, author, lang = '', chapters, sections }: Book): NewBook => ({
  id,
  title: title.en,
  author: author.en,
  lang,
  chapters,
  sections: sections.map(({ n, from, words }) => ({ n, from, words })),
});

/** Goes on with every book that was not all sent, when the app opens. */
export async function resumeSending(): Promise<void> {
  for (const book of await ownBooks())
    if (keptIn(book.id).sent === 'some' && !sendings.has(book.id)) startSending(book);
}

/**
 * Does something for which our server needs this chapter: it is sent first if it isn't there yet. The books on the
 * shelf are always there.
 */
export async function withBook<T>(book: Book, chapter: number, act: () => Promise<T>): Promise<T> {
  if (!isUpload(book.id)) return asPerson(act);
  // Every screen asks for the yes first. If one forgets, nothing leaves this phone.
  if (!isSent(book)) throw new ApiError('bad');
  if (keptIn(book.id).sent === 'all') {
    try {
      return await asPerson(act);
    } catch (error) {
      if (!isRefused(error, 'gone')) throw error;
      // It was cleaned up there. They said yes to this book, so it is sent once more.
      agreeToSend(book);
    }
  }
  await (sendings.get(book.id) ?? startSending(book, chapter)).chapter(chapter);
  return asPerson(act);
}

const isRefused = (error: unknown, why: Refusal) => error instanceof ApiError && error.why === why;

/** By book and section. What was made once is not asked for again in this visit. */
const preparing = new Map<string, Promise<Prepared>>();

/** Makes this section of their own book ready to be told, or finds out that it is only for reading. */
export function prepare(book: Book, n: number): Promise<Prepared> {
  const name = `${book.id}/${n}`;
  const known = preparing.get(name);
  if (known) return known;
  const made = makeReady(book, n);
  preparing.set(name, made);
  made.catch(() => preparing.delete(name));
  return made;
}

async function makeReady(book: Book, n: number): Promise<Prepared> {
  const deliver = newDelivery(new AbortController().signal, offline.set);
  const made = await withBook(book, chapterOf(n), () => deliver(() => api.prepare(book.id, n)));
  if (made.tellable) {
    const { start, question, stage } = made;
    meetSection(book.id, n, { start, question, stage });
  } else await keepForReading(book.id, made.all ? 'all' : n);
  return made;
}

/* Taking it back */

/** Deletes it on our server too. What they told from it stays. */
export async function unsend(book: Book): Promise<void> {
  if (!isSent(book)) return;
  await sendings.get(book.id)?.stop();
  await asPerson(() => api.removeBook(book.id)).catch((error) => {
    if (!isRefused(error, 'gone')) throw error;
  });
  forgetSent(book);
}

/** Deletes everything they told, and every book on our server. The books on this phone stay. */
export async function removeAll(): Promise<void> {
  // Otherwise a list that is still on its way could bring a book back.
  await Promise.all([...sendings.values()].map((sending) => sending.stop()));
  await api.removeAll();
  for (const book of await ownBooks()) if (isSent(book)) forgetSent(book);
}

/** They are asked again before our server gets it. Until then the page is in the language of the book. */
function forgetSent({ id }: Book): void {
  for (const name of preparing.keys()) if (name.startsWith(id)) preparing.delete(name);
  keep(id, { sent: undefined, lang: undefined, guests: undefined });
}
