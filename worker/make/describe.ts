import type { Both, Guest, Person, Shape } from '../../shared/story.ts';
import {
  type AskModel,
  type Described,
  didTheyLive,
  SURE_THEY_ARE_HOLY,
  SURE_THEY_LIVED,
  type Teller,
  whoIsIt,
  whoTellsIt,
} from '../prompts/book.ts';
import { isNarrator, peopleIn } from './characters.ts';
import { isWrittenIn } from './language.ts';
import { dressed, TALL } from './puppets.ts';

/** Makes the people of a section someone to talk with. scripts/try-guests.ts uses this too, so nothing here is kept. */

/** Side by side they still fit on a phone. */
const MOST = 2;
/** Some of those who are named are only spoken of. */
const MOST_ASKED = 4;

/** Asks Prism. Null when it gave no answer. */
export type AskPrism = (state: object, questions: Record<string, string>) => Promise<number[] | null>;

/** `text` is what was read last, in sentences. `everyone` is in the whole book, in the order they were met. */
export async function guestsIn(
  { ask, prism }: { ask: AskModel; prism: AskPrism },
  title: string,
  n: number,
  text: string[][],
  everyone: Person[],
): Promise<Guest[]> {
  const read = text.map((sentences) => sentences.join('')).join('\n');
  const found = peopleIn(read, everyone);
  // In many Hindi books nothing marks what people say, so there “I” can be any of them.
  const known = found.find(isNarrator);
  const isTold = known !== undefined || (isWrittenIn('en', read) && saysI(read));
  const people = found.filter((person) => !isNarrator(person)).slice(0, MOST_ASKED);
  const names = people.map((person) => inText(read, person));
  const state = Object.fromEntries(names.map((name, i) => [`person_${i + 1}`, `${name}, in “${title}”`]));
  const [told, lived, ...described] = await Promise.all([
    isTold ? ask(`guests-${n}-teller`, whoTellsIt(known ? names : [], read)) : null,
    people.length ? prism(state, didTheyLive(people.length)) : [],
    ...names.map((name, i) =>
      ask(
        `guests-${n}-${people[i]?.id}`,
        whoIsIt(name, HE_OR_SHE[(people[i] as Person).shape] ?? 'unknown', read),
      ),
    ),
  ]);
  if (!lived) return [];

  const isTeller = (person: Person) => told !== null && isCalled(person, told.name_in_the_text);
  // Where the book has an “I” of its own, that is none of the others. Named so all the same, it's a mistake.
  const teller = known && people.some(isTeller) ? null : told;
  const others = people.flatMap((person, i): Role[] => {
    const is = described[i];
    const [hasLived = 1, isHoly = 1] = lived.slice(i * 2, i * 2 + 2);
    const isInvented = hasLived < SURE_THEY_LIVED && isHoly < SURE_THEY_ARE_HOLY;
    if (
      !is ||
      is.there !== 'is_there' ||
      !isInvented ||
      isMixedUp(person, is) ||
      (teller && isTeller(person))
    )
      return [];
    const shape = shapeOf(person, is);
    // Of an animal it says how old animals get, and a jackal of three spoke as a child.
    const sound = soundOf(isSound(shape) ? is : { ...is, age: GROWN });
    return [
      { id: person.id, name: nameOf(read, person), person, shape, sound, is, who: whoIs(is, isTold, teller) },
    ];
  });
  const [first, ...rest] = others;
  // Whoever tells it comes after the one who is named most.
  const roles = [first, teller && roleOf(teller, read, known, people.find(isTeller)), ...rest];

  const pictureOf = dressed(everyone);
  const taken: string[] = [];
  return roles
    .filter((role) => role != null)
    .slice(0, MOST)
    .map(({ id, name, person, shape, sound, is, who }) => {
      const voice = voiceFor(shape, sound, taken);
      taken.push(voice.hi);
      return {
        id,
        name,
        picture: pictureOf({ ...person, shape }, 'stand'),
        h: Math.max(TALL[shape], SMALLEST),
        voice,
        who,
        manner: plain(is.manner_in_english),
      };
    });
}

type Role = {
  id: string;
  name: Both;
  person: Person;
  shape: Shape;
  sound: Sound;
  is: Pick<Described, 'manner_in_english'>;
  who: string;
};

const NOBODY: Person = { id: 'teller', latin: 'narrator', hindi: 'मैं', shape: 'man', looks: '' };

/** `known` is the narrator of a Hindi book, and `named` the one with their name, whom others call so. */
function roleOf(is: Teller, read: string, known?: Person, named?: Person): Role {
  const person = named ?? known ?? NOBODY;
  const { name_in_the_text: called, name_in_hindi: hindi } = is;
  const isNamed = NAME.test(called) && read.includes(called) && called !== 'मैं';
  const own = isNamed ? { en: called, hi: isWrittenIn('hi', hindi) ? hindi.trim() : called } : WHO_TELLS;
  return {
    id: person.id,
    name: named ? nameOf(read, named) : own,
    person,
    // Nobody has seen the one who tells it, but how they sound says enough.
    shape: named?.shape ?? known?.shape ?? soundOf(is),
    sound: soundOf(is),
    is,
    who: `${plain(is.who_in_english)}. You tell all of this yourself: the “I” in it is you`,
  };
}
/** Not a whole sentence, and not “unknown”. */
const NAME = /^(?!unknown)[\p{L}\p{M}][\p{L}\p{M} .'’-]{1,29}$/iu;
const isCalled = ({ latin, hindi }: Person, name: string): boolean =>
  NAME.test(name) &&
  [latin, hindi].some((own) => ` ${own} `.includes(` ${name} `) || ` ${name} `.includes(` ${own} `));

/** As the text has it. A model that was asked for Heera didn't find हीरा. */
const inText = (read: string, person: Person): string =>
  read.includes(person.hindi) ? person.hindi : nameOf(read, person).en;

/** By their name alone, Father Wolf was a man. */
function shapeOf({ shape }: Person, { body, who_in_english }: Described): Shape {
  if (!isSound(shape)) return shape;
  if (body === 'human') return BEAST.test(plain(who_in_english)) ? 'animal' : shape;
  return body === 'spirit' ? 'being' : body;
}
/** Asked for his body, 105B says that Father Wolf is human, and describes “a father wolf who”. Not “a man with a dog who”. */
const BEAST =
  /^(?:an?|the) (?:(?!of |with |an? |the )[\w'-]+ ){0,3}(?:wolf|bear|tiger|lion|fox|jackal|dog|cat|horse|donkey|ox|bull|cow|goat|deer|rabbit|mouse|rat|monkey|elephant|snake|panther|pig|frog|bullock|beast|animal)(?: who\b|,|$)/i;

/** An ox was described as the boy who brings him bread. */
const isMixedUp = ({ shape }: Person, { body, who_in_english }: Described): boolean =>
  (shape === 'animal' || shape === 'bird') && body === 'human' && !BEAST.test(plain(who_in_english));

/** For the model. Without it, a farmer became his wife. Told that he was a man, Father Wolf was no wolf. */
const HE_OR_SHE: Partial<Record<Shape, string>> = {
  boy: 'he',
  man: 'he',
  old_man: 'he',
  girl: 'she',
  woman: 'she',
  old_woman: 'she',
  animal: 'an animal',
  bird: 'a bird',
};

/** In percent of the stage, as in guests.json. A mouse that talks has to be seen. */
const SMALLEST = 26;

/* What they are called, and who they are */

/** They have no other name than “I”. */
const WHO_TELLS: Both = { hi: 'कहानी के ‘मैं’', en: 'the storyteller' };

function nameOf(read: string, person: Person): Both {
  const { latin, hindi, shape } = person;
  // The model writes some of them small.
  const en = latin === 'someone' ? hindi : latin.replace(/(?<![\p{L}’'])\p{Ll}/gu, (l) => l.toUpperCase());
  return { hi: hindi, en: `${titleOf(read, latin, shape)}${en}` };
}

/** Everyone calls him Mr. Bennet, so the button does too. The list of people has only his name. */
function titleOf(read: string, name: string, shape: Shape): string {
  const titles = shape === 'man' || shape === 'old_man' ? 'Mr|Dr|Sir|Captain' : 'Mrs|Miss|Lady|Dr';
  const found = read.match(new RegExp(`\\b(?:${titles})\\.? (?=${escaped(name)}\\b)`, 'g')) ?? [];
  return isSound(shape) && found.length > 1 ? (found[0] ?? '') : '';
}
const escaped = (text: string) => text.replace(/[^\p{L}\p{N} ]/gu, '\\$&');

/** In letters. Longer than this, it isn't what we asked for. */
const MOST_LETTERS = 300;
/** It goes into the middle of our own sentence. */
const plain = (words: string) =>
  words
    .slice(0, MOST_LETTERS)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:you are|s?he is) /i, '')
    .replace(/^(?:the|an?) (?=(?:the|an?) )/i, '')
    .replace(/[.\s]+$/, '');

/** Told only that “I” is somebody else, the big brother spoke as the little one. */
function whoIs({ who_in_english }: Described, isTold: boolean, teller: Teller | null): string {
  const who = plain(who_in_english);
  if (!isTold) return who;
  return `${who}. All of this is told by ${teller ? plain(teller.who_in_english) : 'someone else in it'}. The “I” in it is always that one, and never you`;
}

/** What people say to each other, in quotation marks. */
const SPOKEN = /“[^”]*”|"[^"]*"|‘[^’]*’(?!\p{L})/gu;
/** Somebody in the story tells it. */
const saysI = (read: string): boolean =>
  (read.replace(SPOKEN, ' ').match(/(?<![\p{L}\p{M}])I(?![\p{L}\p{M}])/gu) ?? []).length > 2;

/* How they sound */

type Sound = Exclude<Shape, 'animal' | 'bird' | 'being'>;
const GROWN = 40;

/** Asked for a voice, 105B gave an old man's to a doctor in his thirties. It knows how old they are. */
function soundOf({ is_like, age }: Pick<Described, 'is_like' | 'age'>): Sound {
  const isShe = is_like === 'she';
  if (age < 16) return isShe ? 'girl' : 'boy';
  if (age < 60) return isShe ? 'woman' : 'man';
  return isShe ? 'old_woman' : 'old_man';
}

/** Two of each, so that two men in a room are told apart. The Hindi one speaks every language of India. */
const VOICES: Record<Sound, [Both, Both]> = {
  woman: [
    { hi: 'shilpa_hi_narration', en: 'sophia_en_conversational' },
    { hi: 'suhani_hi_social', en: 'zarina_en_conversation' },
  ],
  man: [
    { hi: 'aditya_hi_conversational', en: 'girish_en_documentary' },
    { hi: 'mohit_hi_conversational', en: 'deven_en_conversation' },
  ],
  girl: [
    { hi: 'chhavi_hi_kids', en: 'nupur_en_kids' },
    { hi: 'ritu_hi_kids', en: 'payal_en_edtech' },
  ],
  boy: [
    { hi: 'kunal_hi_kids', en: 'ojas_en_social' },
    { hi: 'vaibhav_hi_social', en: 'sunny_en_social' },
  ],
  old_woman: [
    { hi: 'roopa_hi_narration', en: 'chandrika_en_stories' },
    { hi: 'tanya_hi_narration', en: 'aditi_en_stories' },
  ],
  old_man: [
    { hi: 'ratan_hi_latenight_warm', en: 'shubh_en_narration_gentle' },
    { hi: 'mahesh_hi_documentary', en: 'sarang_en_narration' },
  ],
};

function voiceFor(shape: Shape, sounds: Sound, taken: string[]): Both {
  const [first, second] = VOICES[isSound(shape) ? shape : sounds];
  return taken.includes(first.hi) ? second : first;
}
const isSound = (shape: Shape): shape is Sound => shape in VOICES;
