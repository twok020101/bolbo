import { useEffect, useState } from 'preact/hooks';
import type { Lang, Part, Stage, Story } from '../shared/story.ts';
import { loadStage } from './stage/files.ts';
import { words } from './words.ts';

const stories = import.meta.glob<Story>('../stories/*/story.json', { eager: true, import: 'default' });
const parts = import.meta.glob<Part>('../stories/*/part-*.json', { import: 'default' });

export const allStories: Story[] = Object.values(stories);

export const storyOf = (id: string): Story | undefined => stories[`../stories/${id}/story.json`];

/** Undefined when there is no such part. */
const loadPart = async (story: string, part: number): Promise<Part | undefined> =>
  parts[`../stories/${story}/part-${part}.json`]?.();

/** The words of a part, and the pictures beside them. */
export type PageOf = { text: Part; art: Stage['art'] };

/** Undefined while it loads. 'gone' when there is no such part, 'offline' when it can't be fetched. */
export function usePage(story: string, part: number): PageOf | 'gone' | 'offline' | undefined {
  const [page, setPage] = useState<PageOf | 'gone' | 'offline'>();
  useEffect(() => {
    let left = false;
    const show = (next: typeof page) => left || setPage(next);
    show(undefined);
    // Together, so that no picture pushes the words around after someone has begun to read.
    Promise.all([loadPart(story, part), loadStage(story, part)]).then(
      ([text, { art }]) => show(text ? { text, art } : 'gone'),
      () => show('offline'),
    );
    return () => {
      left = true;
    };
  }, [story, part]);
  return page;
}

/** Only the words, for a screen that can do without them for a moment. */
export function usePart(story: string, part: number): Part | undefined {
  const page = usePage(story, part);
  return typeof page === 'object' ? page.text : undefined;
}

/** Plain text, or a word that opens its meaning. A comma `after` it belongs on the same line. */
export type Bit = string | { word: string; meaning: string; after?: string };

/** A paragraph of a part, cut at its `{word|meaning}` marks. */
export const bitsOf = (paragraph: string): Bit[] =>
  paragraph.split(/(\{[^{}|]+\|[^{}|]+\}\S*)/).flatMap((bit) => {
    const [, word, meaning, after] = bit.match(/^\{(.+)\|(.+)\}(\S*)$/) ?? [];
    return word && meaning ? { word, meaning, after: after || undefined } : bit || [];
  });

/** "बड़े भाई साहब, भाग 1" */
export const titleOf = (id: string, part: number, lang: Lang): string =>
  `${storyOf(id)?.title[lang] ?? ''}, ${words[lang].part(part)}`;
