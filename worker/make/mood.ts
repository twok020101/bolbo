import type { Mood } from '../../shared/telling.ts';
import type { howItFeels, howTheyAre } from '../prompts.ts';

/** What the chances from Prism mean for the stage. */

export type Feelings = Record<keyof typeof howItFeels, number>;
export type Brothers = Record<keyof typeof howTheyAre, number>;

/** From this chance of a yes it is one. Below it, everything stays as the story has it. */
const LIKELY = 0.5;
export const isLikely = (chance = 0): boolean => chance >= LIKELY;

/** Fear makes the big brother tower. Someone they laugh at or feel sorry for is small. */
export function sizeOf({ afraid, laughed_at, pitied }: Brothers): 'towering' | 'small' | undefined {
  const small = Math.max(laughed_at, pitied);
  if (isLikely(afraid) && afraid > small) return 'towering';
  return isLikely(small) ? 'small' : undefined;
}

export function moodOf(feelings: Feelings, isAfraid: boolean): Mood {
  // Fear makes a telling sad too, so being afraid of him settles it.
  if (isAfraid && isLikely(feelings.scary)) return 'scary';
  const [likeliest] = Object.entries(feelings).sort(([, a], [, b]) => b - a) as [Mood, number][];
  return likeliest && isLikely(likeliest[1]) ? likeliest[0] : 'plain';
}
