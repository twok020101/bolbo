import { expect, it } from 'vitest';
import { type Actor, type Person, SHAPES, type Shape, type Stage } from '../../shared/story.ts';
import { stageOf } from '../../worker/make/puppets.ts';

const puppets = import.meta.glob<string>(
  ['../../web/stage/puppets/*.webp', '../../stories/*/pictures/p*.webp', '!../../**/*.shadow.webp'],
  { eager: true, import: 'default', query: '?inline' },
);
const stages = import.meta.glob<Stage>('../../stories/*/stage-1??.json', { eager: true, import: 'default' });

/** Its width as a part of its height, which a WebP with see-through parts says in bytes 24 to 29. */
function ratioOf(path: string): number {
  const [, data = ''] = puppets[path]?.split(',') ?? [];
  const byte = Uint8Array.from(atob(data.slice(0, 40)), (letter) => letter.charCodeAt(0));
  const side = (at: number) => 1 + (byte[at] ?? 0) + 256 * (byte[at + 1] ?? 0);
  return side(24) / side(27);
}

/** Where someone ends on the right. All is in percent of a stage that is 9 wide and 16 high. */
function endOf({ id, picture, x, h }: Actor, story = ''): number {
  const own = `../../stories/${story}/pictures/${picture.replace(/^[a-z_]+(?=-)/, id)}.webp`;
  const path = own in puppets ? own : `../../web/stage/puppets/${picture}.webp`;
  expect(puppets).toHaveProperty([path]);
  return x + (h * ratioOf(path) * 16) / 9;
}

const person = (id: string, shape: Shape) => ({ id, shape }) as Person;
const pairs = SHAPES.flatMap((first) => SHAPES.map((second) => ({ first, second })));

it.each(pairs)('$first and $second fit on the stage together', ({ first, second }) => {
  const casting = {
    scene: 'here',
    first: person('a', first),
    second: person('b', second),
    doing: 'waits' as const,
  };
  const thing = { name: 'watch', words: ['watch'] };
  const { scenes } = stageOf([casting, { ...casting, scene: 'there', thing }], ({ id }) => [id]);
  for (const actors of Object.values(scenes)) {
    const [a, b] = ['a', 'b'].map((id) => actors.find((actor) => actor.id === id));
    if (!a || !b) throw new Error('Someone is missing');
    expect(endOf(a)).toBeLessThan(b.x);
    expect(endOf(b)).toBeLessThanOrEqual(100);
  }
});

it.each(Object.entries(stages))('nobody in %s stands half off the stage', (file, { scenes, answer }) => {
  const story = file.split('/').at(-2);
  const people = [...Object.values(scenes).flat(), ...answer].filter(({ picture }) =>
    /-(stand|act|low)$/.test(picture),
  );
  for (const actor of people)
    expect(endOf(actor, story), `${actor.id} as ${actor.picture}`).toBeLessThanOrEqual(100);
});
