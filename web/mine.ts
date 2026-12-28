import type { MyTelling } from '../shared/api.ts';
import { filmOf, nextSection } from '../shared/book.ts';
import { isUpload } from '../shared/upload.ts';
import { ApiError, api } from './api.ts';
import { meetBook } from './book/met.ts';
import { bookOf, shelf } from './stories.ts';

/** What a person's own page knows about the things they told. */

export type Mine = { id: string; tellings: MyTelling[] };

/** Everything they finished, newest first. Someone without the cookie has told nothing. */
export async function myPage(): Promise<Mine> {
  try {
    const { id, tellings } = await api.me();
    for (const { story, part, title } of tellings) if (title) meetBook(story, part, { title });
    return { id, tellings };
  } catch (error) {
    if (error instanceof ApiError && error.why === 'gone') return { id: '', tellings: [] };
    throw error;
  }
}

export const myTellings = async (): Promise<MyTelling[]> => (await myPage()).tellings;

/** The books of which they told everyone parts that follow each other. Those can be watched as one film. */
export function myFilms(tellings: MyTelling[]): { story: string; parts: number[] }[] {
  const open = tellings.filter(
    ({ audience, review }) => audience === 'everyone' && (review === 'passed' || review === 'approved'),
  );
  return [...new Set(open.map(({ story }) => story))].flatMap((story) => {
    const book = bookOf(story);
    const told = open.filter((telling) => telling.story === story).map(({ part }) => part);
    const parts = book && !isUpload(story) ? filmOf(book, told) : [];
    return parts.length ? [{ story, parts }] : [];
  });
}

export type News =
  | 'notPosted'
  | 'hidden' // reported or removed: only its teller still sees it
  | 'checking' // waits for the owner
  | 'liked'
  | 'told';

export function newsOf({ audience, review, hearts }: MyTelling): News {
  if (audience === 'me') return 'notPosted';
  if (review === 'removed') return 'hidden';
  if (audience === 'everyone' && review === 'held') return 'checking';
  return hearts ? 'liked' : 'told';
}

/** Without the answers they gave in someone else's family. */
export const ownStories = (tellings: MyTelling[]) => tellings.filter(({ replyTo }) => !replyTo);

export type StoryPart = { story: string; part: number };

/** The part after the one they told last. Undefined when that was the end of the book. */
export function nextPart([last]: StoryPart[]): StoryPart | undefined {
  if (!last) return firstPart();
  const book = bookOf(last.story);
  const next = book && nextSection(book, last.part);
  return next && { story: last.story, part: next.n };
}

export const firstPart = (): StoryPart => ({
  story: shelf[0]?.id ?? '',
  part: shelf[0]?.sections[0]?.n ?? 1,
});
