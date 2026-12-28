import { describe, expect, it } from 'vitest';
import { BOOKS, EVERYONE, PLAIN } from '../../scripts/people-looks.ts';
import type { Stage } from '../../shared/story.ts';
import { withPictures } from '../../web/stage/files.ts';
import { CLOTHES } from '../../worker/make/puppets.ts';

const stages = import.meta.glob<Stage>('../../stories/*/stage-*.json', { eager: true, import: 'default' });

const POSES = ['stand', 'act', 'low'];
/** Every file that scripts/draw-people.ts writes, without the shadows. */
const files = EVERYONE.flatMap(({ to }) => POSES.map((pose) => `${to}-${pose}`));

const castOf = ({ scenes, cast = [], answer }: Stage) => [
  ...Object.values(scenes).flat(),
  ...cast,
  ...answer,
];
/** The plain puppets, also in the clothes of the second and the third of a book. */
const plain = files
  .filter((file) => file.startsWith('web/'))
  .flatMap((file) => CLOTHES.map((clothes) => file.replace(/-(?=\w+$)/, `${clothes}-`)));
/** The people on a stage when these files exist. */
const peopleOn = (stage: Stage, book: string, drawn: string[]) => {
  const isDrawn = (name: string) =>
    drawn.includes(`stories/${book}/pictures/${name}`) || drawn.includes(`web/stage/puppets/${name}`);
  return castOf(withPictures(stage, isDrawn)).filter(({ rod }) => rod);
};

// We gave everyone in Kabuliwala a place and a pose by hand, under their own names.
const books = Object.keys(BOOKS).filter((book) => book !== 'kabuliwala');

describe.each(books)('the people of %s', (book) => {
  const told = Object.entries(stages).filter(([path]) => path.includes(`/${book}/`));
  const drawn = Object.keys(BOOKS[book] ?? {});

  it('are all on the stage of a told section', () => {
    const seen = new Set(told.flatMap(([, stage]) => castOf(stage)).map(({ id }) => id));
    expect(drawn.filter((id) => !seen.has(id))).toEqual([]);
  });

  it('are found by the stage: their own picture, then the plain one, then nobody', () => {
    for (const [, stage] of told) {
      const all = castOf(stage).filter(({ rod }) => rod);
      const own = peopleOn(stage, book, [...files, ...plain]).map(({ picture }) => picture);
      expect(own).toEqual(
        all.map(({ id, picture }) => (drawn.includes(id) ? picture.replace(/^\w+(?=-)/, id) : picture)),
      );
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
