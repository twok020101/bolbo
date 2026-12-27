import type { Both, Guest, Person, Shape } from '../../shared/story.ts';
import { type AskModel, type Described, type Sound, whoAreThey } from '../prompts/book.ts';
import { isNarrator, peopleIn } from './characters.ts';
import { dressed, TALL } from './puppets.ts';

/** Makes the people of a section someone to talk with. scripts/try-guests.ts uses this too, so nothing here is kept. */

/** Side by side they still fit on a phone. */
const MOST = 2;

/** `text` is what was read last, in sentences. `everyone` is in the whole book, in the order they were met. */
export async function guestsIn(
  ask: AskModel,
  n: number,
  text: string[][],
  everyone: Person[],
): Promise<Guest[]> {
  const read = text.map((sentences) => sentences.join('')).join('\n');
  const people = peopleIn(read, everyone).slice(0, MOST);
  if (people.length === 0) return [];
  const names = people.map((person) => (isNarrator(person) ? person.hindi : nameOf(person).en));
  const answer = await ask(`guests-${n}`, whoAreThey(names, read));
  const pictureOf = dressed(everyone);
  const others: string[] = [];
  return people.flatMap((person, i) => {
    const described = answer?.[`name_${i + 1}`];
    if (described?.is !== 'made_up') return [];
    const voice = voiceFor(person.shape, described.sounds_like, others);
    others.push(voice.hi);
    return [
      {
        id: person.id,
        name: nameOf(person),
        picture: pictureOf(person, 'stand'),
        h: Math.max(TALL[person.shape], SMALLEST),
        voice,
        who: whoIs(person, described, read),
        manner: plain(described.manner_in_english),
      },
    ];
  });
}

/** In percent of the stage, as in guests.json. A mouse that talks has to be seen. */
const SMALLEST = 26;

/* What they are called, and who they are */

/** In a Hindi book the one who tells it has no other name than “I”. */
const TELLER: Both = { hi: 'कहानी के ‘मैं’', en: 'the storyteller' };

function nameOf(person: Person): Both {
  if (isNarrator(person)) return TELLER;
  const { latin, hindi } = person;
  // The model writes some of them small.
  const en = latin === 'someone' ? hindi : latin.replace(/(?<![\p{L}’'])\p{Ll}/gu, (l) => l.toUpperCase());
  return { hi: hindi, en };
}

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

function whoIs(person: Person, { who_in_english, tells_it }: Described, read: string): string {
  const who = plain(who_in_english);
  if (isNarrator(person) || (tells_it === 'yes' && saysI(read))) {
    return `${who}. You tell all of this yourself: the “I” in it is you`;
  }
  return saysI(read) ? `${who}. Someone else tells all of this: the “I” in it is not you` : who;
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
  const isBeast = shape === 'animal' || shape === 'bird' || shape === 'being';
  const [first, second] = VOICES[isBeast ? sounds : shape];
  return taken.includes(first.hi) ? second : first;
}
