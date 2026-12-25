import type { MyTelling } from '../shared/api.ts';
import { ApiError, api } from './api.ts';
import { allStories, storyOf } from './stories.ts';

/** What a person's own page knows about the things they told. */

/** Everything they finished, newest first. Someone without the cookie has told nothing. */
export async function myTellings(): Promise<MyTelling[]> {
  try {
    return (await api.me()).tellings;
  } catch (error) {
    if (error instanceof ApiError && error.why === 'gone') return [];
    throw error;
  }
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

/** The part after the one they told last. Undefined when that was the end of the story. */
export function nextPart([last]: StoryPart[]): StoryPart | undefined {
  if (!last) return firstPart();
  const { story, part } = last;
  return part < (storyOf(story)?.parts ?? 0) ? { story, part: part + 1 } : undefined;
}

export const firstPart = (): StoryPart => ({ story: allStories[0]?.id ?? '', part: 1 });
