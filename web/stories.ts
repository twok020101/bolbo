import type { Part, Story } from '../shared/story.ts';

const stories = import.meta.glob<Story>('../stories/*/story.json', { eager: true, import: 'default' });
const parts = import.meta.glob<Part>('../stories/*/part-*.json', { import: 'default' });

export const allStories: Story[] = Object.values(stories);

export const storyOf = (id: string): Story | undefined => stories[`../stories/${id}/story.json`];

/** Loaded when it is opened. Undefined when there is no such part. */
export const loadPart = async (story: string, part: number): Promise<Part | undefined> =>
  parts[`../stories/${story}/part-${part}.json`]?.();
