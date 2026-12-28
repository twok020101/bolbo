/** The stage's files in stories/. Only their addresses are in the app: each is fetched when a video needs it. */

import { type Actor, type Character, EMPTY_STAGE, type Stage } from '../../shared/story.ts';

const stages = import.meta.glob<Stage>('../../stories/*/stage-*.json', { import: 'default' });
const pictures = import.meta.glob<string>(
  ['../../stories/*/pictures/*.webp', '!../../stories/*/pictures/p[0-9]*.webp'],
  { eager: true, import: 'default', query: '?url&no-inline' },
);
/** Plain puppets by shape, such as girl-stand, for every book that has none of its own. */
const puppets = import.meta.glob<string>(['./puppets/*.webp', '!./puppets/thing-*'], {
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

/** Knows nothing until a stage needs a thing that any book can use. Their addresses are not in the app itself. */
let thingOf = (_: string): string => '';
const findThings = () =>
  import('./things.ts').then(
    (things) => {
      thingOf = things.thingOf;
    },
    // The puppets play without them.
    () => {},
  );

/** The same for the people of each book. Until then, and without them, plain puppets play. */
let personOf = (_story: string, _picture: string): string => '';
export const findPeople = () =>
  import('./people.ts').then(
    (people) => {
      personOf = people.personOf;
    },
    () => {},
  );

/** The stages of books that people brought, which come from our server together with a video or a telling. */
const brought = new Map<string, Stage>();
export const bringStage = (story: string, part: number, stage: Stage): void => {
  brought.set(`${story}/${part}`, stage);
};

/** Without its stage file, or when that cannot be fetched, a part still plays: the teller's words, large. */
export const loadStage = async (story: string, part: number): Promise<Stage> => {
  const theirs = brought.get(`${story}/${part}`);
  const load = stages[`../../stories/${story}/stage-${part}.json`];
  const stage = theirs ?? (await load?.().catch(() => undefined)) ?? EMPTY_STAGE;
  const needs = JSON.stringify(stage);
  await Promise.all([
    needs.includes('"thing-') && findThings(),
    !theirs && /"id":"p\d/.test(needs) && findPeople(),
  ]);
  return withPictures(stage, (name) => pictureOf(story, name) !== '');
};

/** The shape in the name of a person's picture, such as girl-stand. */
const SHAPE = /^[a-z_]+(?=-(stand|act|low)$)/;
/** A book's own person is drawn under their id, as p1-stand. Until then the plain girl-stand plays them. */
const namesOf = ({ id, picture }: Actor) => [picture.replace(SHAPE, id), picture];

/** Only what can be seen. A puppet that nobody has drawn yet would leave a hole, with its rod and its moves. */
export function withPictures(stage: Stage, isDrawn: (picture: string) => boolean): Stage {
  const drawn = (actors: Actor[]) =>
    actors.flatMap((actor) => {
      const picture = namesOf(actor).find((name) => isDrawn(name));
      return picture ? [{ ...actor, picture }] : [];
    });
  const scenes = Object.entries(stage.scenes).map(([id, actors]) => [id, drawn(actors)]);
  return {
    scenes: Object.fromEntries(scenes),
    ...(stage.cast && { cast: drawn(stage.cast) }),
    answer: drawn(stage.answer),
    hint: isDrawn(stage.hint) ? stage.hint : '',
    art: Object.fromEntries(Object.entries(stage.art).filter(([, picture]) => isDrawn(picture))),
  };
}

/** Empty for a story whose puppets are the same for everyone. */
export const loadCast = async (story: string): Promise<Character[]> =>
  (await casts[`../../stories/${story}/cast.json`]?.()) ?? [];

/** '' when nobody has drawn it. A name can say whose it is, as in `bade-bhai-sahab/boy`. */
export function pictureOf(story: string, name: string): string {
  const [file = '', owner = story] = name.split('/').reverse();
  return (
    pictures[`../../stories/${owner}/pictures/${file}.webp`] ??
    puppets[`./puppets/${file}.webp`] ??
    // In other clothes, someone still has the same shadow.
    puppets[`./puppets/${file.replace(/_[bc](?=-)/, '')}.webp`] ??
    (personOf(owner, file) || thingOf(file))
  );
}

export const musicOf = (story: string): string | undefined => music[`../../stories/${story}/music.mp3`];
