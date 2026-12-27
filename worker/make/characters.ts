import { countWords } from '../../shared/sentences.ts';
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
/** Asked about among the names of a chapter. */
const WHO_SAYS_I = 'the one who says I';
/** With fewer people than this, we ask who has no name. */
const ENOUGH = 3;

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
  const isEnglish = isWrittenIn('en', text);
  const named = isEnglish ? await peopleWithNames(ask, chapter, text, known) : known;
  // "The tiger" and "the old woman" have no name to find.
  if (isEnglish && peopleIn(text, named).length >= ENOUGH) return named;
  const question = whoIsHere(piecesOf(startOf(paragraphs), 3), isEnglish ? 'en' : 'hi');
  const { people = [] } = (await ask(isEnglish ? `others-${chapter}` : `people-${chapter}`, question)) ?? {};
  return withNew(named, people.map(withoutThe).filter(isInText(text)).map(fromText));
}

/** Whoever has a name in an English text, and the one who says "I". */
async function peopleWithNames(
  ask: AskModel,
  chapter: number,
  text: string,
  known: Person[],
): Promise<Person[]> {
  const names = namesIn(text)
    .filter((name) => !known.some(({ latin }) => isSameName(latin, name)))
    .slice(0, MOST_NAMES);
  if (isToldByI(text) && !known.some(isNarrator)) names.push(WHO_SAYS_I);
  if (names.length === 0) return known;
  const answer = await ask(`people-${chapter}`, whoIsNamed(names, text.slice(0, OPENING)));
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
  const names = [...counts].filter(([name, count]) => count >= 2 && !NOBODY.test(name));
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

/** 105B took Thursday for a man, and "your Majesty" for a woman. */
const NOBODY =
  /^(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|January|February|March|April|May|June|July|August|September|October|November|December|Christmas|Majesty|Highness|Lordship|Ladyship|God|Heaven|Nature|Fear|Death|Time)$/;

/** Does someone tell this themselves, outside of what is said aloud? */
export function isToldByI(text: string): boolean {
  const told = text.replace(/“[^”\n]*”?|"[^"\n]*"?/g, ' ');
  return (told.match(/\bI\b/g)?.length ?? 0) > countWords(told) / 150;
}

function fromName(latin: string, named: Named | undefined): NewPerson[] {
  if (named?.what !== 'someone') return [];
  const shape = SHAPES.find((one) => one === named.shape);
  if (!shape) return [];
  const looks = safe(named.looks_in_english);
  if (latin === WHO_SAYS_I) return [{ latin: NARRATOR, hindi: I_IN_HINDI, shape, looks }];
  const hindi = isWrittenIn('hi', named.hindi) ? named.hindi.normalize('NFC').trim() : latin;
  return [{ latin, hindi, shape, looks }];
}

/** Its name goes into our own words for the next question, so it can't be just anything. */
const NAME_IN_LATIN = /^[a-z][a-z .'’-]{0,29}$/i;

const withoutThe = (found: Found): Found => ({
  ...found,
  name_in_the_text: found.name_in_the_text.trim().replace(/^(?:the|an?|his|her) /i, ''),
});

function fromText({ name_in_the_text: name, other_name, shape, looks_in_english }: Found): NewPerson {
  const [latin, hindi] = isWrittenIn('hi', name) ? [other_name, name] : [name, other_name];
  return {
    latin: NAME_IN_LATIN.test(latin) ? latin : 'someone',
    hindi: isWrittenIn('hi', hindi) ? hindi.normalize('NFC').trim() : latin,
    shape,
    looks: safe(looks_in_english),
  };
}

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

/** There is more than one colonel in a long book, and only one Openshaw. */
const TITLES =
  /^(?:Mrs?|Miss|Dr|Doctor|Sir|Lord|Lady|Colonel|Captain|Major|Uncle|Aunt|Old|Young|Little|Big|डॉक्टर|डॉ|मिस|मिसेज़|सर|लॉर्ड|लेडी|कर्नल|कैप्टन|मेजर|चाचा|चाची|बूढ़ा|बूढ़ी|छोटा|छोटी|बड़ा|बड़ी)$/;

/** The words that mean only this person: not साहब, when there are two of them. */
export function wordsFor(person: Person, people: Person[]): string[] {
  const names = ({ latin, hindi }: Person) =>
    [latin, hindi].flatMap((name) => {
      const words = name.split(/[\s.]+/).filter((word) => word.length > 2);
      const own = words.filter((word) => !TITLES.test(word));
      return own.length > 0 ? own : words;
    });
  const others = people.filter(({ id }) => id !== person.id).flatMap(names);
  const own = names(person).filter((word) => !others.includes(word));
  return own.length > 0 ? [...new Set(own)] : [person.latin, person.hindi];
}

/** More would only confuse the model. */
const MOST_IN_SECTION = 6;

/** At the start of a word: मीर is not in अमीर. "The tiger" is also the Tiger. */
function placesOf(text: string, word: string): number[] {
  const all = ` ${withoutSigns(text).replace(/[^\p{L}\p{M}]/gu, ' ')}`;
  const words = word === word.toLowerCase() ? all.toLowerCase() : all;
  const found: number[] = [];
  for (
    let at = words.indexOf(` ${withoutSigns(word)}`);
    at >= 0;
    at = words.indexOf(` ${withoutSigns(word)}`, at + 1)
  )
    found.push(at);
  return found;
}

/** Who comes up in this text, whoever is named most first. Someone who says "I" is always there. */
export const peopleIn = (text: string, people: Person[]): Person[] =>
  people
    .map((person) => ({
      person,
      times: isNarrator(person)
        ? isWrittenIn('en', text) && !isToldByI(text)
          ? 0
          : Number.POSITIVE_INFINITY
        : Math.max(...wordsFor(person, people).map((word) => placesOf(text, word).length)),
    }))
    .filter(({ times }) => times > 0)
    .sort((a, b) => b.times - a.times)
    .slice(0, MOST_IN_SECTION)
    .map(({ person }) => person);

/**
 * Who is on the stage: whom the model chose, except that two at most who are named in its own sentence come first. In a
 * long book it mixed them up: "Holmes sends Watson a telegram", with McCarthy and Watson.
 */
export function asNamed(when: string, chosen: Person[], people: Person[]): Person[] {
  const placeOf = (person: Person) =>
    Math.min(
      ...wordsFor(person, people)
        .filter((word) => /^[a-z]/i.test(word))
        .flatMap((word) => placesOf(when, word)),
    );
  const named = people
    .filter((person) => Number.isFinite(placeOf(person)))
    .sort((a, b) => placeOf(a) - placeOf(b));
  const cast = chosen.slice(0, 2);
  for (const person of named.slice(0, 2)) {
    if (cast.includes(person)) continue;
    const at = cast.findLastIndex((one) => !named.includes(one));
    if (cast.length < 2) cast.push(person);
    else if (at >= 0) cast[at] = person;
  }
  return cast;
}
