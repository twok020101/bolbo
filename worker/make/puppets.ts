import type { Actor, Move, Person, Shape, Stage } from '../../shared/story.ts';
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

/** Each shape has these three, and there is no time for more. */
export type Pose = 'stand' | 'act' | 'low';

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
/** Someone who faces the first, as far to the right as the widest man fits. */
const RIGHT = 60;
const RIGHT_ANIMAL = 55;

/**
 * How far from the left each of them stands, and how tall the thing is. On a phone, one as wide as tall just fits. An
 * animal on four legs takes as much room as two people.
 */
function placesFor({ first, second, thing }: Casting) {
  if (first && second) {
    if (second.shape === 'animal') return { first: 2, second: RIGHT_ANIMAL, thing: 29, tall: 13 };
    if (first.shape === 'animal') return { first: 2, second: RIGHT, thing: 42, tall: 12 };
    return thing ? { first: 2, second: RIGHT, thing: 37, tall: 16 } : { first: 4, second: RIGHT };
  }
  if (first) return thing ? { first: 10, thing: 52, tall: 24 } : { first: 30 };
  return { thing: 30, tall: 36 };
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

const lead = (person: Person, x: number, picture: string, moves: Move[]): Actor => ({
  id: person.id,
  picture,
  x,
  y: FLOOR,
  h: person.h ?? TALL[person.shape],
  rod: true,
  voice: true,
  enter: 'left',
  acts: moves.map((move, i) => ({ move, by: 2 + 3 * i })),
  idle: ['nod', 'lean', 'look'],
});

/** Faces whoever leads, and comes on when they are named, or a moment later. */
const other = (person: Person, x: number, picture: string, names: string[]): Actor => ({
  id: person.id,
  picture,
  x,
  y: FLOOR,
  h: person.h ?? TALL[person.shape],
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
  /** Whoever leads, never in the same picture twice in a row if there is another. */
  const leader = (person: Person, x: number, doing: Doing): Actor => {
    const [usual, instead] = DO[doing];
    const [pose, ...moves] = pictureOf(person, usual[0]) === last ? instead : usual;
    last = pictureOf(person, pose);
    return lead(person, x, last, moves);
  };
  const actorsIn = (casting: Casting): Actor[] => {
    const { first, second, thing, doing } = casting;
    const places = placesFor(casting);
    const people = [
      ...(first ? [leader(first, places.first ?? 30, doing)] : []),
      ...(first && second
        ? [other(second, places.second ?? RIGHT, pictureOf(second, 'stand'), namesOf(second))]
        : []),
    ];
    if (!thing) return people;
    const prop: Actor = {
      id: 'thing',
      picture: pictureOfThing(thing.name),
      x: places.thing ?? 32,
      y: FLOOR,
      h: places.tall ?? 24,
      enter: 'drop',
      // Alone on the stage, it is there from the start.
      ...(first && { on: thing.words, by: 2.4 }),
      acts: [{ move: 'wag', by: first ? 5 : 2 }],
      idle: ['wag', 'hop'],
    };
    // Whoever comes later is in front. An animal is so low that the thing would hide its face.
    const isLow = first?.shape === 'animal' || second?.shape === 'animal';
    return isLow ? [prop, ...people] : [...people, prop];
  };
  const listener = castings.find(({ first }) => first)?.first;
  const hint = castings.find(({ thing }) => thing)?.thing;
  return {
    scenes: Object.fromEntries(castings.map((casting) => [casting.scene, actorsIn(casting)])),
    cast: here.map((person) =>
      other(
        person,
        person.shape === 'animal' ? RIGHT_ANIMAL : RIGHT,
        pictureOf(person, 'stand'),
        namesOf(person),
      ),
    ),
    answer: listener ? [leader(listener, 4, 'talks')] : [],
    hint: hint ? pictureOfThing(hint.name) : '',
    art: {},
  };
}
