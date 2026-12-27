import type { Actor, Move, Person, Pose, Shape, Stage } from '../../shared/story.ts';
import type { Doing } from '../prompts/book.ts';

/**
 * Puts the people of a scene on the stage: the model said who and what, and all places and moves are ours. The numbers
 * come from the stage that was made by hand for Bade Bhai Sahab.
 */

/** Who and what is seen in one scene. `words` bring the thing on, in every language people may use. */
export type Casting = {
  scene: string;
  first?: Person;
  second?: Person;
  doing: Doing;
  thing?: { name: string; words: string[] };
};

export const TALL: Record<Shape, number> = {
  boy: 43,
  girl: 43,
  man: 56,
  woman: 53,
  old_man: 52,
  old_woman: 49,
  animal: 15,
  bird: 18,
  being: 40,
};

/** How wide the plain puppet of each shape is in each pose, as a part of its height. */
export const WIDE: Record<Shape, Record<Pose, number>> = {
  boy: { stand: 0.28, act: 0.7, low: 0.37 },
  girl: { stand: 0.34, act: 0.72, low: 0.39 },
  man: { stand: 0.26, act: 0.36, low: 0.58 },
  woman: { stand: 0.3, act: 0.36, low: 0.73 },
  old_man: { stand: 0.27, act: 0.38, low: 0.58 },
  old_woman: { stand: 0.28, act: 0.4, low: 0.6 },
  animal: { stand: 1.57, act: 1.64, low: 1.73 },
  bird: { stand: 0.89, act: 0.95, low: 0.76 },
  being: { stand: 0.36, act: 0.68, low: 0.41 },
};

/** How to stand, and two moves. */
type Way = [Pose, Move, Move];

/** The second is for someone who was already seen like the first in the scene before. */
const DO: Record<Doing, [Way, Way]> = {
  talks: [
    ['stand', 'nod', 'lean'],
    ['stand', 'lean', 'wag'],
  ],
  moves: [
    ['act', 'hop', 'creep'],
    ['stand', 'creep', 'hop'],
  ],
  finds: [
    ['act', 'look', 'jump'],
    ['stand', 'jump', 'look'],
  ],
  scolds: [
    ['act', 'wag', 'lean'],
    ['stand', 'lean', 'wag'],
  ],
  sad: [
    ['low', 'droop', 'sob'],
    ['low', 'sob', 'droop'],
  ],
  hides: [
    ['low', 'creep', 'droop'],
    ['low', 'droop', 'look'],
  ],
  happy: [
    ['act', 'hop', 'jump'],
    ['stand', 'jump', 'nod'],
  ],
  waits: [
    ['stand', 'look', 'nod'],
    ['stand', 'lean', 'look'],
  ],
  works: [
    ['low', 'lean', 'nod'],
    ['stand', 'lean', 'look'],
  ],
};

/** On the floor, in percent of the stage. */
const FLOOR = 18;
/** Left free at both sides, and between two people. */
const EDGE = 2;
/** Someone who faces the first stands here, or as far to the left as they need. */
const RIGHT = 60;
/** The stage is 9 wide and 16 high: something as wide as tall takes this much more of its width than of its height. */
const ACROSS = 16 / 9;
/** An animal that is lower than this would have its face hidden by a thing in front of it. */
const LOW = 20;

type Place = { x: number; h: number };
type Places = { first: Place; second: Place; thing: Place };

const heightOf = ({ shape, h }: Person) => h ?? TALL[shape];
const widthOf = (person: Person, pose: Pose) =>
  heightOf(person) * (person.wide ?? WIDE[person.shape])[pose] * ACROSS;

/** Someone at their own size, or as big as this part of the stage's width lets them be. */
function placeIn(room: number, x: number, person: Person, pose: Pose): Place {
  const smaller = Math.min(1, room / widthOf(person, pose));
  return { x, h: Math.floor(heightOf(person) * smaller) };
}

/**
 * How far from the left everyone stands, and how tall. Two who need more room than there is both get smaller, as if seen
 * from farther away, so that an elephant stays bigger than the boy who rides it.
 */
function placesFor({ first, second, thing }: Casting, pose: Pose): Partial<Places> {
  if (!first) return { thing: { x: 30, h: 36 } };
  const wide = widthOf(first, pose);
  if (!second) {
    if (!thing)
      return { first: placeIn(100 - 2 * EDGE, Math.max(EDGE, Math.min(30, 50 - wide / 2)), first, pose) };
    if (wide <= 42) return { first: placeIn(42, 10, first, pose), thing: { x: 52, h: 24 } };
    if (wide <= 56) return { first: placeIn(56, EDGE, first, pose), thing: { x: 54, h: 24 } };
    return { first: placeIn(66, EDGE, first, pose), thing: { x: 70, h: 16 } };
  }
  const other = widthOf(second, 'stand');
  const smaller = Math.min(1, (100 - 3 * EDGE) / (wide + other));
  const end = EDGE + wide * smaller;
  const x = Math.max(end + EDGE, Math.min(RIGHT, 100 - EDGE - other * smaller));
  const h = smaller < 1 ? 13 : 16;
  return {
    first: { x: EDGE, h: Math.floor(heightOf(first) * smaller) },
    second: { x: Math.floor(x), h: Math.floor(heightOf(second) * smaller) },
    // In front of the two, where they meet.
    thing: { x: Math.round((end + x - h * ACROSS) / 2), h },
  };
}

/** Every shape has these clothes, which scripts/dress-people.ts makes. The first are the ones it was drawn in. */
export const CLOTHES = ['', '_b', '_c'] as const;

/** The names of its pictures, until someone draws this person or this thing for the book: girl-stand, thing-watch. */
type PictureOf = (person: Person, pose: Pose) => string;
export const pictureOfThing = (name: string) => `thing-${name.toLowerCase().replaceAll(/[^a-z]+/g, '-')}`;

/** The second man of a book wears other clothes than the first, and keeps them to its end. */
export function dressed(everyone: Person[]): PictureOf {
  const clothes = new Map(
    everyone.map(({ id, shape }, i) => {
      const before = everyone.slice(0, i).filter((other) => other.shape === shape).length;
      return [id, CLOTHES[before % CLOTHES.length]];
    }),
  );
  return ({ id, shape }, pose) => `${shape}${clothes.get(id) ?? ''}-${pose}`;
}

const lead = ({ id }: Person, { x, h }: Place, picture: string, moves: Move[]): Actor => ({
  id,
  picture,
  x: Math.round(x),
  y: FLOOR,
  h,
  rod: true,
  voice: true,
  enter: 'left',
  acts: moves.map((move, i) => ({ move, by: 2 + 3 * i })),
  idle: ['nod', 'lean', 'look'],
});

/** Faces whoever leads, and comes on when they are named, or a moment later. */
const other = ({ id }: Person, { x, h }: Place, picture: string, names: string[]): Actor => ({
  id,
  picture,
  x,
  y: FLOOR,
  h,
  rod: true,
  flip: true,
  enter: 'right',
  on: names,
  by: 1.2,
  acts: [{ move: 'look', by: 3.5 }],
  idle: ['look', 'nod'],
});

/**
 * `namesOf` are the words that mean only this person. `here` are those who come up in the section, and `everyone` is in
 * the whole book, in the order they were met.
 */
export function stageOf(
  castings: Casting[],
  namesOf: (person: Person) => string[],
  here: Person[],
  everyone: Person[],
): Stage {
  const pictureOf = dressed(everyone);
  let last = '';
  /** Never in the same picture twice in a row if there is another. */
  const wayOf = (person: Person, doing: Doing) => {
    const [usual, instead] = DO[doing];
    const [pose, ...moves] = pictureOf(person, usual[0]) === last ? instead : usual;
    last = pictureOf(person, pose);
    return { pose, picture: last, moves };
  };
  const actorsIn = (casting: Casting): Actor[] => {
    const { first, second, thing, doing } = casting;
    const way = first && wayOf(first, doing);
    const places = placesFor(casting, way?.pose ?? 'stand');
    const people = [
      ...(first && way && places.first ? [lead(first, places.first, way.picture, way.moves)] : []),
      ...(second && places.second
        ? [other(second, places.second, pictureOf(second, 'stand'), namesOf(second))]
        : []),
    ];
    if (!thing || !places.thing) return people;
    const prop: Actor = {
      id: 'thing',
      picture: pictureOfThing(thing.name),
      ...places.thing,
      y: FLOOR,
      enter: 'drop',
      // Alone on the stage, it is there from the start.
      ...(first && { on: thing.words, by: 2.4 }),
      acts: [{ move: 'wag', by: first ? 5 : 2 }],
      idle: ['wag', 'hop'],
    };
    // Whoever comes later is in front.
    const isLow = people.some(
      ({ id, h }) => h < LOW && [first, second].some((who) => who?.id === id && who.shape === 'animal'),
    );
    return isLow ? [prop, ...people] : [...people, prop];
  };
  const listener = castings.find(({ first }) => first)?.first;
  const answers = listener && wayOf(listener, 'talks');
  const hint = castings.find(({ thing }) => thing)?.thing;
  return {
    scenes: Object.fromEntries(castings.map((casting) => [casting.scene, actorsIn(casting)])),
    // They come on beside whoever is there.
    cast: here.map((person) => {
      const x = person.shape === 'animal' ? 55 : RIGHT;
      return other(
        person,
        placeIn(100 - EDGE - x, x, person, 'stand'),
        pictureOf(person, 'stand'),
        namesOf(person),
      );
    }),
    answer:
      listener && answers
        ? [lead(listener, placeIn(50, 4, listener, answers.pose), answers.picture, answers.moves)]
        : [],
    hint: hint ? pictureOfThing(hint.name) : '',
    art: {},
  };
}
