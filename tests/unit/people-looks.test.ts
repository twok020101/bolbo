import { describe, expect, it } from 'vitest';
import { BOOKS, EVERYONE, PLAIN } from '../../scripts/people-looks.ts';
import type { Person, Stage } from '../../shared/story.ts';
import { withPictures } from '../../web/stage/files.ts';

const people = import.meta.glob<Person[]>('../../stories/*/people.json', { eager: true, import: 'default' });
const stages = import.meta.glob<Stage>('../../stories/*/stage-1??.json', { eager: true, import: 'default' });

const POSES = ['stand', 'act', 'low'];
/** Every file that scripts/draw-people.ts writes, without the shadows. */
const files = EVERYONE.flatMap(({ to }) => POSES.map((pose) => `${to}-${pose}`));

const castOf = ({ scenes, answer }: Stage) => [...Object.values(scenes).flat(), ...answer];
/** The people on a stage when these files exist. */
const peopleOn = (stage: Stage, book: string, drawn: string[]) => {
  const isDrawn = (name: string) =>
    drawn.includes(`stories/${book}/pictures/${name}`) || drawn.includes(`web/stage/puppets/${name}`);
  return castOf(withPictures(stage, isDrawn)).filter(({ rod }) => rod);
};

// Kabuliwala has no stage of its own yet.
const books = Object.keys(BOOKS).filter((book) => book !== 'kabuliwala');

describe.each(books)('the people of %s', (book) => {
  const told = Object.entries(stages).filter(([path]) => path.includes(`/${book}/`));
  const cast = told.flatMap(([, stage]) => castOf(stage).filter(({ rod }) => rod));

  it('are exactly those on the stage of a told section', () => {
    const known = people[`../../stories/${book}/people.json`]?.map(({ id }) => id) ?? [];
    const seen = known.filter((id) => cast.some((actor) => actor.id === id));
    expect(Object.keys(BOOKS[book] ?? {})).toEqual(seen);
  });

  it('are found by the stage: their own picture, then the plain one, then nobody', () => {
    const plain = files.filter((file) => file.startsWith('web/'));
    for (const [, stage] of told) {
      const all = castOf(stage).filter(({ rod }) => rod);
      const own = peopleOn(stage, book, files);
      expect(own.map(({ picture }) => picture.replace(/-\w+$/, ''))).toEqual(all.map(({ id }) => id));
      expect(peopleOn(stage, book, plain)).toEqual(all);
      expect(peopleOn(stage, book, [])).toEqual([]);
    }
  });
});

it('one person without a picture does not change the others', () => {
  const [stage] = Object.entries(stages).flatMap(([path, one]) =>
    path.endsWith('/alice/stage-101.json') ? [one] : [],
  );
  if (!stage) throw new Error('No stage');
  const names = peopleOn(
    stage,
    'alice',
    files.filter((file) => !file.includes('/alice/pictures/p2')),
  ).map(({ picture }) => picture);
  expect(names).toContain('animal-act');
  expect(names).toContain('p1-stand');
});

it('nobody is described in words that the model or the cut-out would get wrong', () => {
  expect(Object.keys(PLAIN)).toHaveLength(9);
  for (const { name, look } of EVERYONE) {
    const words = Object.values(look).join('; ');
    // The background's colour is cut away. “With no beard” would end the sentence there, see `visible` in prompts.ts.
    expect(words, name).not.toMatch(
      /(light|pale|sky|baby) blue|turquoise|\b(and|but|with) (no|none|nothing)\b/i,
    );
    // A name could bring back the face of an actor.
    expect(words, name).not.toMatch(/alice|holmes|watson|adler|begum|mirza|filby|rahmat|mini\b/i);
  }
});
