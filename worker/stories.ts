import type { Part, Story } from '../shared/story.ts';

const stories = import.meta.glob<Story>('../stories/*/story.json', { eager: true, import: 'default' });
const parts = import.meta.glob<Part>('../stories/*/part-*.json', { eager: true, import: 'default' });

export const storyOf = (id: string): Story | undefined => stories[`../stories/${id}/story.json`];

/** Undefined unless people can tell this part, not only read it. */
export const tellablePart = (story: string, part: number): Part | undefined =>
  storyOf(story)?.tellable.includes(part) ? parts[`../stories/${story}/part-${part}.json`] : undefined;
