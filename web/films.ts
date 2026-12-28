import type { StoryFilm } from '../shared/api.ts';
import { api } from './api.ts';
import { bookOf } from './stories.ts';

/** Asked for once in a visit, so that the shelf stands still when someone comes back to it. */
let known: StoryFilm[] | undefined;

/** Those that can be watched, the most liked first. A book can be newer than this copy of the app. */
export async function allFilms(): Promise<StoryFilm[]> {
  known ??= (await api.films()).filter(({ story }) => bookOf(story));
  return known;
}

export const filmsNow = (): StoryFilm[] | undefined => known;
