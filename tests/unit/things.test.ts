import { describe, expect, it } from 'vitest';
import type { Stage } from '../../shared/story.ts';
import { loadStage, pictureOf } from '../../web/stage/files.ts';
import { thingOf } from '../../web/stage/things.ts';

const drawings = import.meta.glob<string>('../../web/stage/puppets/thing-*.svg', {
  eager: true,
  import: 'default',
  query: '?raw',
});
const stages = import.meta.glob<Stage>('../../stories/*/stage-*.json', { eager: true, import: 'default' });

/** Which drawing it is, without the rest of its address. */
const found = (name: string) => thingOf(name).match(/thing-([a-z-]+)/)?.[1] ?? '';

describe('a thing that any book can use', () => {
  it.each([
    ['pocket-watch', 'watch'],
    ['old-door', 'door'],
    ['locked-door', 'locked-door'],
    ['big-old-chess-board', 'chessboard'],
    ['doors', 'door'],
    ['wooden-boxes', 'box'],
    ['heap-of-leaves', 'leaves'],
    ['bag-of-gold', 'bag-of-gold'],
    ['bag-of-money', 'money-bag'],
    ['bowl-of-milk', 'bowl'],
    ['cup-of-hot-tea', 'cup'],
    ['chair-with-a-lamp', 'chair'],
    ['red-carpet', 'rug'],
    ['picture-frame', 'picture-frames'],
    ['armchair', 'chair'],
    ['door-lock', 'locked-door'],
    ['bottle-of-medicine', 'bottle'],
    ['old-greatcoat', 'coat'],
    ['magnifying-glass', 'magnifying-glass'],
    ['looking-glass', 'mirror'],
  ])('is found when the book says %s', (said, drawing) => {
    expect(found(`thing-${said}`)).toBe(drawing);
    expect(thingOf(`thing-${said}.shadow`)).toContain(`thing-${drawing}.shadow`);
  });

  it.each(['thing-bat', 'thing-door-bell', 'thing-', 'door', 'girl-stand', 'thing-watch.png', ''])(
    'is not made up for "%s"',
    (name) => {
      expect(thingOf(name)).toBe('');
    },
  );
});

it.each(Object.entries(drawings))('%s stands on the stage as it should', (file, drawing) => {
  const name = file.match(/thing-[a-z-]+/)?.[0] ?? '';
  expect(thingOf(`${name}.shadow`), 'run scripts/draw-shadows.ts').toContain(`${name}.shadow`);
  // The stage goes by its height, so a wide one has air above it. An image needs a size as well as a viewBox.
  const [, width = 0, height = 0] =
    drawing.match(/viewBox="-?\d+ -?\d+ (\d+) (\d+)" width="\1" height="\2"/)?.map(Number) ?? [];
  expect(width).toBeGreaterThan(0);
  expect(height).toBeGreaterThanOrEqual(width);
  expect(drawing.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/http|<script|<text|<image/);
});

it.each(Object.keys(stages))('every thing in %s is drawn', async (file) => {
  const [, story = '', part] = file.match(/stories\/([a-z-]+)\/stage-(\d+)/) ?? [];
  const thingsIn = ({ scenes, hint }: Stage) =>
    [...Object.values(scenes).flatMap((actors) => actors.map(({ picture }) => picture)), hint].filter(
      (name) => name.startsWith('thing-'),
    );
  const stage = await loadStage(story, Number(part));
  expect(thingsIn(stage)).toEqual(thingsIn(stages[file] as Stage));
  for (const name of thingsIn(stage)) expect(pictureOf(story, `${name}.shadow`)).toContain('.shadow');
});
