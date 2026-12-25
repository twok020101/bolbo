/** The stage's files in stories/. Only their addresses are in the app: each is fetched when a video needs it. */

import type { Character, Stage } from '../../shared/story.ts';

const stages = import.meta.glob<Stage>('../../stories/*/stage-*.json', { import: 'default' });
const pictures = import.meta.glob<string>('../../stories/*/pictures/*.webp', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});
const music = import.meta.glob<string>('../../stories/*/music.mp3', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});

const casts = import.meta.glob<Character[]>('../../stories/*/cast.json', { import: 'default' });

const EMPTY: Stage = { scenes: {}, answer: [], hint: '', art: {} };

/** Without its stage file, or when that cannot be fetched, a part still plays: the teller's words, large. */
export const loadStage = async (story: string, part: number): Promise<Stage> => {
  const stage = stages[`../../stories/${story}/stage-${part}.json`]?.().catch(() => EMPTY);
  return (await stage) ?? EMPTY;
};

/** Empty for a story whose puppets are the same for everyone. */
export const loadCast = async (story: string): Promise<Character[]> =>
  (await casts[`../../stories/${story}/cast.json`]?.()) ?? [];

export const pictureOf = (story: string, name: string): string =>
  pictures[`../../stories/${story}/pictures/${name}.webp`] ?? '';

export const musicOf = (story: string): string | undefined => music[`../../stories/${story}/music.mp3`];
