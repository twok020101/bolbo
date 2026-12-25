import { type Person, SHAPES } from '../../shared/story.ts';
import { type AskModel, type Found, type Named, whoIsHere, whoIsNamed } from '../prompts/book.ts';
import { isDrawable } from './allowed.ts';
import { isWrittenIn } from './language.ts';
import { piecesOf } from './pieces.ts';

/** Finds who is in a chapter, and keeps one list for the whole book, so that everyone looks the same to its end. */

/** New ones in a chapter. Whoever is named less does little. */
const MOST_NAMES = 6;
/** In letters. The people of a chapter are mostly met at its beginning. */
const OPENING = 2500;
const HINDI_OPENING = 6000;
/** What the teller of a Hindi story calls themselves. Some books leave out the dot. */
const I_IN_HINDI = 'मैं';
const NARRATOR = 'narrator';

/**
 * Everyone who was known before, and who is new in this chapter. It is a list of paragraphs, each cut into sentences.
 * Without an answer nobody is new, and scenes can do without people.
 */
export async function peopleOf(
  ask: AskModel,
  chapter: number,
  paragraphs: string[][],
  known: Person[],
): Promise<Person[]> {
  const text = paragraphs.map((sentences) => sentences.join('')).join('\n');
  const step = `people-${chapter}`;
  if (!isWrittenIn('en', text)) {
    const { people = [] } = (await ask(step, whoIsHere(piecesOf(startOf(paragraphs), 3)))) ?? {};
    return withNew(known, people.filter(isInText(text)).map(fromText));
  }
  const names = namesIn(text)
    .filter((name) => !known.some(({ latin }) => isSameName(latin, name)))
    .slice(0, MOST_NAMES);
  if (names.length === 0) return known;
  const answer = await ask(step, whoIsNamed(names, text.slice(0, OPENING)));
  return withNew(
    known,
    names.flatMap((name, i) => fromName(name, answer?.[`name_${i + 1}`])),
  );
}

type NewPerson = Omit<Person, 'id'>;

function withNew(known: Person[], found: NewPerson[]): Person[] {
  const people = [...known];
  for (const person of found) {
    const isKnown = people.some(
      ({ latin, hindi }) => isSameName(hindi, person.hindi) || isSameName(latin, person.latin),
    );
    if (!isKnown) people.push({ id: `p${people.length + 1}`, ...person });
  }
  return people;
}

/** "Rabbit" and "White Rabbit" are one. */
const isSameName = (a: string, b: string) => isPartOf(a, b) || isPartOf(b, a);
const isPartOf = (name: string, longer: string) => ` ${longer} `.includes(` ${name} `);

/**
 * Capitals in the middle of a sentence, that come up twice or more: "the White Rabbit", "Mr. Jabez Wilson". It also
 * finds London and Monday, so the model is asked what they are. The most frequent comes first.
 */
export function namesIn(text: string): string[] {
  const counts = new Map<string, number>();
  const NAME =
    /(?<=[a-z,;] (?:the )?(?:(?:Mrs?|Dr)\. )?)(?!(?:Mrs?|Dr)\.)[A-Z][a-z]+(?:[A-Z][a-z]+)?(?: (?:St\. )?[A-Z][a-z]+)?/g;
  for (const [name] of text.matchAll(NAME)) counts.set(name, (counts.get(name) ?? 0) + 1);
  const names = [...counts].filter(([, count]) => count >= 2);
  // Sherlock Holmes is mostly called Holmes. The fuller name stands for both.
  return names
    .filter(([name]) => !names.some(([other]) => other !== name && isPartOf(name, other)))
    .map(([name]) => {
      const all = names.filter(([other]) => isPartOf(other, name));
      return { name, count: all.reduce((sum, [, count]) => sum + count, 0) };
    })
    .sort((a, b) => b.count - a.count)
    .map(({ name }) => name);
}

function fromName(latin: string, named: Named | undefined): NewPerson[] {
  if (named?.what !== 'someone') return [];
  const shape = SHAPES.find((one) => one === named.shape);
  if (!shape) return [];
  const hindi = isWrittenIn('hi', named.hindi) ? named.hindi.normalize('NFC').trim() : latin;
  return [{ latin, hindi, shape, looks: safe(named.looks_in_english) }];
}

/** Its name goes into our own words for the next question, so it can't be just anything. */
const NAME_IN_LATIN = /^[a-z][a-z .'’-]{0,29}$/i;

const fromText = ({ name_in_the_text, english, shape, looks_in_english }: Found): NewPerson => ({
  latin: NAME_IN_LATIN.test(english) ? english : 'someone',
  hindi: name_in_the_text.normalize('NFC').trim(),
  shape,
  looks: safe(looks_in_english),
});

const safe = (looks: string) => (isDrawable(looks) ? looks.replace(/\s+/g, ' ').trim() : '');

/** The model sometimes makes a name up. Spelling with and without the small signs is the same. */
const isInText =
  (text: string) =>
  ({ name_in_the_text: name }: Found): boolean =>
    name.trim() !== '' && withoutSigns(text).includes(withoutSigns(name));
const withoutSigns = (text: string) => text.normalize('NFC').replace(/[\u093c\u0901\u0902]/g, '');

function startOf(paragraphs: string[][]): string[][] {
  let letters = 0;
  return paragraphs.filter((sentences) => {
    const isStart = letters < HINDI_OPENING;
    letters += sentences.join('').length;
    return isStart;
  });
}

export const isNarrator = ({ latin, hindi }: Person): boolean => hindi === I_IN_HINDI || latin === NARRATOR;

/** The words that mean only this person: not साहब, when there are two of them. */
export function wordsFor(person: Person, people: Person[]): string[] {
  const names = ({ latin, hindi }: Person) => `${latin} ${hindi}`.split(/[\s.]+/).filter((w) => w.length > 2);
  const others = people.filter(({ id }) => id !== person.id).flatMap(names);
  const own = names(person).filter((word) => !others.includes(word));
  return own.length > 0 ? [...new Set(own)] : [person.latin, person.hindi];
}

/** More would only confuse the model. */
const MOST_IN_SECTION = 6;

/** At the start of a word: मीर is not in अमीर. */
const timesIn = (text: string, word: string): number => {
  const words = ` ${withoutSigns(text).replace(/[^\p{L}\p{M}]+/gu, ' ')}`;
  return words.split(` ${withoutSigns(word)}`).length - 1;
};

/** Who comes up in this text, whoever is named most first. Someone who says "I" is always there. */
export const peopleIn = (text: string, people: Person[]): Person[] =>
  people
    .map((person) => ({
      person,
      times: isNarrator(person)
        ? Number.POSITIVE_INFINITY
        : Math.max(...wordsFor(person, people).map((word) => timesIn(text, word))),
    }))
    .filter(({ times }) => times > 0)
    .sort((a, b) => b.times - a.times)
    .slice(0, MOST_IN_SECTION)
    .map(({ person }) => person);
