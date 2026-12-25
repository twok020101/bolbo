import { useEffect, useState } from 'preact/hooks';
import type { Lang, Part, Story } from '../shared/story.ts';
import { words } from './words.ts';

const stories = import.meta.glob<Story>('../stories/*/story.json', { eager: true, import: 'default' });
const parts = import.meta.glob<Part>('../stories/*/part-*.json', { import: 'default' });

export const allStories: Story[] = Object.values(stories);

export const storyOf = (id: string): Story | undefined => stories[`../stories/${id}/story.json`];

/** Loaded when it is opened. Undefined when there is no such part. */
export const loadPart = async (story: string, part: number): Promise<Part | undefined> =>
  parts[`../stories/${story}/part-${part}.json`]?.();

/** Undefined until it is loaded. */
export function usePart(story: string, part: number): Part | undefined {
  const [loaded, setLoaded] = useState<Part>();
  useEffect(() => {
    let left = false;
    loadPart(story, part).then((words) => !left && setLoaded(words));
    return () => {
      left = true;
    };
  }, [story, part]);
  return loaded;
}

/** Plain text, or a word that opens its meaning. */
export type Bit = string | { word: string; meaning: string };

/** A paragraph of a part, cut at its `{word|meaning}` marks. */
export const bitsOf = (paragraph: string): Bit[] =>
  paragraph.split(/(\{[^{}|]+\|[^{}|]+\})/).flatMap((bit) => {
    const [, word, meaning] = bit.match(/^\{(.+)\|(.+)\}$/) ?? [];
    return word && meaning ? { word, meaning } : bit || [];
  });

/** "बड़े भाई साहब, भाग 1" */
export const titleOf = (id: string, part: number, lang: Lang): string =>
  `${storyOf(id)?.title[lang] ?? ''}, ${words[lang].part(part)}`;
