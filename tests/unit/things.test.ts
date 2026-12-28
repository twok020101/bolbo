import { describe, expect, it } from 'vitest';
import { thingNamed } from '../../web/stage/things.ts';

/** Which of our drawings it is. */
const drawing = (name: string) => thingNamed(name).match(/thing-([a-z-]+)\.svg/)?.[1];

describe('our own drawing of what a teller named', () => {
  it.each([
    ['cricket bat', 'cricket-bat'],
    ['Paper Boat', 'paper-boat'],
    ['biscuit tin', 'tin'],
    ['glass marbles', 'marble'],
    ['cup of tea', 'cup'],
    ['black hat', 'hat'],
    ['wardrobe', 'cupboard'],
    ['ceiling fan', 'electric-fan'],
    ['geometry compass', 'compass'],
    ['alarm clock', 'clock'],
    ['cashew nuts', 'almond'],
    ['old paper', 'paper'],
    ['newspaper', 'newspaper'],
  ])('%s', (name, found) => {
    expect(drawing(name)).toBe(found);
  });

  it('is nothing rather than something else', () => {
    for (const name of ['', 'waterfall', 'bat', '???']) expect(thingNamed(name)).toBe('');
  });
});
