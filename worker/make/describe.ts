import type { Both, Guest, Person, Shape } from '../../shared/story.ts';
import {
  type AskModel,
  type Described,
  didTheyLive,
  type Sound,
  SURE_THEY_LIVED,
  whoAreThey,
} from '../prompts/book.ts';
import { isNarrator, peopleIn } from './characters.ts';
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
  const people = withTeller(peopleIn(read, everyone).slice(0, MOST_ASKED), read);
  if (people.length === 0) return [];
  const names = people.map((person) => `${calledIn(read, person)}, ${KIND[person.shape]}`);
  const state = Object.fromEntries(names.map((name, i) => [`person_${i + 1}`, `${name}, in “${title}”`]));
  const [answer, lived] = await Promise.all([
    ask(`guests-${n}`, whoAreThey(names, read)),
    prism(state, didTheyLive(people.length)),
  ]);
  if (!answer || !lived) return [];
  // In some books nothing marks what people say, so “I” can be any of them.
  const teller =
    saysI(read) && !/^(?:nobody|no one|none)\b/i.test(answer.i_is_in_english.trim())
      ? plain(answer.i_is_in_english)
      : '';

  const isInvented = (i: number) => lived.slice(i * 2, i * 2 + 2).every((chance) => chance < SURE_THEY_LIVED);
  const cast = people
    .map((person, i) => ({ person, is: answer[`person_${i + 1}`], isInvented: isInvented(i) }))
    .filter((one): one is Role => one.isInvented && one.is?.there === 'is_there');
  // Someone with a name may be the one who tells it. Then “I” is nobody else.
  const isTold = !teller || cast.some(({ person, is }) => !isNarrator(person) && is.tells_it === 'yes');
  const chosen = cast.filter(({ person }) => !(isTold && person === TELLER)).slice(0, MOST);
  const pictureOf = dressed(everyone);
  const taken: string[] = [];
  return chosen.map(({ person, is }) => {
    // Nobody has seen the one who tells it, but how they sound says enough.
    const shape = person === TELLER ? is.sounds_like : person.shape;
    const voice = voiceFor(shape, is.sounds_like, taken);
    taken.push(voice.hi);
    return {
      id: person.id,
      name: nameOf(read, person),
      picture: pictureOf({ ...person, shape }, 'stand'),
      h: Math.max(TALL[shape], SMALLEST),
      voice,
      who: whoIs(person, is, teller),
      manner: plain(is.manner_in_english),
    };
  });
}
type Role = { person: Person; is: Described; isInvented: true };

/** In English nobody finds the one who tells it, as “I” is no name. They come after whoever is named most. */
const TELLER: Person = { id: 'teller', latin: 'narrator', hindi: 'मैं', shape: 'man', looks: '' };
function withTeller(people: Person[], read: string): Person[] {
  if (!saysI(read) || people.some(isNarrator)) return people;
  return [...people.slice(0, 1), TELLER, ...people.slice(1)];
}

/** For the model. Without it, a farmer became his wife. */
const KIND: Record<Shape, string> = {
  boy: 'a boy',
  girl: 'a girl',
  man: 'a man',
  woman: 'a woman',
  old_man: 'an old man',
  old_woman: 'an old woman',
  animal: 'an animal',
  bird: 'a bird',
  being: 'a being',
};
const calledIn = (read: string, person: Person): string => {
  if (person === TELLER) return 'the one who tells it and says “I”';
  return isNarrator(person) ? person.hindi : nameOf(read, person).en;
};

/** In percent of the stage, as in guests.json. A mouse that talks has to be seen. */
const SMALLEST = 26;

/* What they are called, and who they are */

/** They have no other name than “I”. */
const WHO_TELLS: Both = { hi: 'कहानी के ‘मैं’', en: 'the storyteller' };

function nameOf(read: string, person: Person): Both {
  if (isNarrator(person)) return WHO_TELLS;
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
    .replace(/^you are /i, '')
    .replace(/[.\s]+$/, '');

/** `teller` is who says “I” there. Told only that it is somebody else, the big brother spoke as the little one. */
function whoIs(person: Person, { who_in_english, tells_it }: Described, teller: string): string {
  const who = plain(who_in_english);
  if (isNarrator(person) || (teller && tells_it === 'yes')) {
    return `${who}. You tell all of this yourself: the “I” in it is you`;
  }
  if (!teller) return who;
  return `${who}. All of this is told by ${teller}: the “I” in it is always that one, and never you`;
}

/** What people say to each other, in quotation marks. */
const SPOKEN = /“[^”]*”|"[^"]*"|‘[^’]*’(?!\p{L})/gu;
/** Somebody in the story tells it. */
const saysI = (read: string): boolean =>
  (read.replace(SPOKEN, ' ').match(/(?<![\p{L}\p{M}])(?:I|मैं|मैंने|मुझे|मेरे|मेरा|मेरी)(?![\p{L}\p{M}])/gu) ?? [])
    .length > 2;

/* How they sound */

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
