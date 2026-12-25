import { expect, it } from 'vitest';
import { type Brothers, type Feelings, moodOf, sizeOf } from '../../worker/make/mood.ts';

const feelings = (some: Partial<Feelings>): Feelings => ({
  funny: 0.1,
  scary: 0.1,
  tender: 0.1,
  sad: 0.1,
  exciting: 0.1,
  ...some,
});
const brothers = (some: Partial<Brothers>): Brothers => ({
  afraid: 0.1,
  laughed_at: 0.1,
  pitied: 0.1,
  big_brother_glasses: 0,
  little_brother_glasses: 0,
  ...some,
});

it.each([
  ['the likeliest feeling', { funny: 0.9, exciting: 0.6 }, false, 'funny'],
  ['nothing when no feeling is likely', { tender: 0.49 }, false, 'plain'],
  ['fear before sorrow when he is feared', { scary: 0.84, sad: 0.89 }, true, 'scary'],
  ['sorrow when he is not', { scary: 0.84, sad: 0.89 }, false, 'sad'],
])('hears %s', (_, some, isAfraid, mood) => {
  expect(moodOf(feelings(some), isAfraid)).toBe(mood);
});

it.each([
  ['towers over someone who fears him', { afraid: 0.9 }, 'towering'],
  ['is small when they laugh at him', { afraid: 0.6, laughed_at: 0.7 }, 'small'],
  ['is small when they feel sorry for him', { pitied: 0.5 }, 'small'],
  ['is as usual otherwise', { afraid: 0.4 }, undefined],
])('the big brother %s', (_, some, size) => {
  expect(sizeOf(brothers(some))).toBe(size);
});
