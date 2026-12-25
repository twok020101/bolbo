import type { Character, Part, Story } from '../shared/story.ts';

const stories = import.meta.glob<Story>('../stories/*/story.json', { eager: true, import: 'default' });
const parts = import.meta.glob<Part>('../stories/*/part-*.json', { eager: true, import: 'default' });

const casts = import.meta.glob<Character[]>('../stories/*/cast.json', { eager: true, import: 'default' });
/** As data addresses, which is how FLUX takes them. */
const sheets = import.meta.glob<string>('../stories/*/cast-*.jpg', {
  eager: true,
  import: 'default',
  query: '?inline',
});

export const storyOf = (id: string): Story | undefined => stories[`../stories/${id}/story.json`];

/** Undefined unless people can tell this part, not only read it. */
export const tellablePart = (story: string, part: number): Part | undefined =>
  storyOf(story)?.tellable.includes(part) ? parts[`../stories/${story}/part-${part}.json`] : undefined;

/** The characters that are redrawn for each teller. None for a story whose puppets are the same for everyone. */
export const castOfStory = (story: string): Character[] => casts[`../stories/${story}/cast.json`] ?? [];

export const sheetOf = (story: string, { sheet }: Character): string =>
  sheets[`../stories/${story}/${sheet}`] ?? '';
