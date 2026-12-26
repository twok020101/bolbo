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

const TALL: Record<Shape, number> = {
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

const DO: Record<Doing, { pose: Pose; moves: [Move, Move] }> = {
  talks: { pose: 'stand', moves: ['nod', 'lean'] },
  moves: { pose: 'act', moves: ['hop', 'creep'] },
  finds: { pose: 'act', moves: ['look', 'jump'] },
  scolds: { pose: 'act', moves: ['wag', 'lean'] },
  sad: { pose: 'low', moves: ['droop', 'sob'] },
  hides: { pose: 'low', moves: ['creep', 'droop'] },
  happy: { pose: 'act', moves: ['hop', 'jump'] },
  waits: { pose: 'stand', moves: ['look', 'nod'] },
  works: { pose: 'low', moves: ['lean', 'nod'] },
};

/** On the floor, in percent of the stage. */
const FLOOR = 18;

/**
 * How far from the left each of them stands, and how tall the thing is. On a phone, one as wide as tall just fits. An
 * animal on four legs takes as much room as two people.
 */
function placesFor({ first, second, thing }: Casting) {
  if (first && second) {
    if (second.shape === 'animal') return { first: 2, second: 55, thing: 29, tall: 13 };
    if (first.shape === 'animal') return { first: 2, second: 66, thing: 44, tall: 12 };
    return thing ? { first: 2, second: 66, thing: 40, tall: 16 } : { first: 4, second: 62 };
  }
  if (first) return thing ? { first: 10, thing: 52, tall: 24 } : { first: 30 };
  return { thing: 30, tall: 36 };
}

/** The names of its pictures, until someone draws this person or this thing for the book: girl-stand, thing-watch. */
export const pictureOf = ({ shape }: Person, pose: Pose) => `${shape}-${pose}`;
export const pictureOfThing = (name: string) => `thing-${name.toLowerCase().replaceAll(/[^a-z]+/g, '-')}`;

const lead = (person: Person, x: number, doing: Doing): Actor => {
  const { pose, moves } = DO[doing];
  return {
    id: person.id,
    picture: pictureOf(person, pose),
    x,
    y: FLOOR,
    h: TALL[person.shape],
    rod: true,
    voice: true,
    enter: 'left',
    acts: moves.map((move, i) => ({ move, by: 2 + 3 * i })),
    idle: ['nod', 'lean', 'look'],
  };
};

/** Faces whoever leads, and comes on when they are named, or a moment later. */
const other = (person: Person, x: number, names: string[]): Actor => ({
  id: person.id,
  picture: pictureOf(person, 'stand'),
  x,
  y: FLOOR,
  h: TALL[person.shape],
  rod: true,
  flip: true,
  enter: 'right',
  on: names,
  by: 1.2,
  acts: [{ move: 'look', by: 3.5 }],
  idle: ['look', 'nod'],
});

/** `namesOf` are the words that mean only this person. */
export function stageOf(castings: Casting[], namesOf: (person: Person) => string[]): Stage {
  const actorsIn = (casting: Casting): Actor[] => {
    const { first, second, thing, doing } = casting;
    const places = placesFor(casting);
    const people = [
      ...(first ? [lead(first, places.first ?? 30, doing)] : []),
      ...(first && second ? [other(second, places.second ?? 62, namesOf(second))] : []),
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
    answer: listener ? [lead(listener, 4, 'talks')] : [],
    hint: hint ? pictureOfThing(hint.name) : '',
    art: {},
  };
}
