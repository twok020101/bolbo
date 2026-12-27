import { type Block, type Book, type Section, sectionsIn } from '../../shared/book.ts';
import {
  bestOf,
  findCuts,
  hasWords,
  type Kind,
  paragraphsIn,
  paragraphsOf,
  type Stop,
  sectionsAt,
  sectionWords,
} from '../../shared/sections.ts';
import { countWords } from '../../shared/sentences.ts';
import type { Both, Cue, Person, SceneWords, Stage } from '../../shared/story.ts';
import {
  type Around,
  type AskModel,
  type End,
  type Happening,
  howToInvite,
  LETTERS,
  type Letter,
  type Sorted,
  type WordsToHear,
  whatEndsHere,
  whatHappens,
  whichKind,
  wordsToHear,
} from '../prompts/book.ts';
import { isThing } from './allowed.ts';
import { asNamed, isNarrator, namesIn, peopleIn, peopleOf, wordsFor } from './characters.ts';
import { bare } from './keywords.ts';
import { isWrittenIn } from './language.ts';
import { piecesOf } from './pieces.ts';
import { type Casting, stageOf } from './puppets.ts';
import { questionFor } from './questions.ts';
import { beginningOf, keywordsFrom, START } from './simpler.ts';

/**
 * Makes the sections of a book tellable. These steps are given a way to ask 105B, so that the script on the owner's
 * computer and the Worker can share them. Whatever has no answer gets something simpler from simpler.ts.
 */

/* Once for a book */

const OPENING = 1500;
const MOST_TITLES = 12;

/** Without an answer it is a book for everyone in which nobody is drawn. */
export async function sortBook(ask: AskModel, book: Book, opening: Block[]): Promise<Sorted> {
  const lang = book.lang === 'hi' ? 'hi' : 'en';
  const question = whichKind({
    title: book.title[lang],
    author: book.author[lang],
    chapters: book.chapters.map(({ title }) => title).slice(0, MOST_TITLES),
    opening: opening
      .map(({ t }) => t)
      .join('\n')
      .slice(0, OPENING),
  });
  return (await ask('kind', question)) ?? { kind: 'unclear', readers: 'everyone' };
}

/** Nobody tells holy books with puppets. */
export const canBeTold = ({ kind }: Sorted): boolean => kind !== 'religious';
/** In other books they could be real people, and those are never drawn. */
export const hasMadeUpPeople = ({ kind }: Sorted) => kind === 'story' || kind === 'plays' || kind === 'poems';

/** How many words a section of this book has. */
export function targetFor({ kind, readers }: Sorted, bookWords: number): number {
  const cutAs: Kind =
    kind === 'poems'
      ? 'poems'
      : readers === 'children'
        ? 'children'
        : kind === 'ideas' || kind === 'life'
          ? 'ideas'
          : 'story';
  return sectionWords(bookWords, cutAs);
}

/* Once for a chapter */

export type Ready = { n: number; cue: Cue; stage: Stage };
export type ReadyChapter = { sections: Section[]; people: Person[]; ready: Ready[] };

/** `people` are those of the chapters before. A chapter that someone can tell already is never cut again. */
export async function prepareChapter(
  ask: AskModel,
  book: Book,
  chapter: number,
  blocks: Block[],
  sorted: Sorted,
  people: Person[],
): Promise<ReadyChapter> {
  const before = sectionsIn(book, chapter);
  const isDone = before.length > 0 && before.every(({ tellable }) => tellable);
  if (isDone || !canBeTold(sorted)) return { sections: before, people, ready: [] };
  const bookWords = book.chapters.reduce((sum, { words }) => sum + words, 0);
  const sections = before.some(({ tellable }) => tellable)
    ? before
    : await cutChapter(ask, chapter, blocks, targetFor(sorted, bookWords));
  const everyone = hasMadeUpPeople(sorted)
    ? await peopleOf(ask, chapter, paragraphsIn(blocks), people)
    : people;

  const ready: Ready[] = [];
  for (const section of sections) {
    const { n, tellable } = section;
    if (tellable) continue;
    const text = paragraphsOf({ sections }, section, blocks);
    // A heading or a picture alone has nothing to tell.
    if (text.length > 0) ready.push({ n, ...(await prepareSection(ask, n, text, everyone)) });
  }
  const isReady = (n: number) => ready.some((section) => section.n === n);
  return {
    sections: sections.map((section) => (isReady(section.n) ? { ...section, tellable: true } : section)),
    people: everyone,
    ready,
  };
}

/** More places in one request would cost more than what is set aside for it. */
const MOST_CUTS = 6;

/** Asks what each place is where the chapter could stop, and stops at the best ones. */
export async function cutChapter(
  ask: AskModel,
  chapter: number,
  blocks: Block[],
  target: number,
): Promise<Section[]> {
  const cuts = findCuts(blocks, target);
  // Where the writer paused there is no choice.
  const open = cuts.filter((stops) => stops.length > 1);
  const chosen = new Map<Stop[], Stop>();
  for (let from = 0; from < open.length; from += MOST_CUTS) {
    const some = open.slice(from, from + MOST_CUTS);
    const question = whatEndsHere(some.map((stops) => stops.map((stop) => around(blocks, stop))));
    const answer = await ask(`stops-${chapter}-${from / MOST_CUTS + 1}`, question);
    for (const [i, stops] of some.entries()) chosen.set(stops, bestStop(stops, answer?.[`cut_${i + 1}`]));
  }
  return sectionsAt(
    chapter,
    blocks,
    cuts.map((stops) => (chosen.get(stops) ?? bestOf(stops)).from),
  );
}

function around(blocks: Block[], { from: [at, sentence] }: Stop): Around {
  const text = blocks[at]?.t ?? '';
  const middle = blocks[at]?.s?.[sentence] ?? 0;
  if (middle > 0) return { before: text.slice(0, middle).trimEnd(), after: text.slice(middle) };
  return {
    before: blocks.slice(0, at).findLast(hasWords)?.t ?? '',
    after: blocks.slice(at).find(hasWords)?.t ?? '',
  };
}

const WORTH: Record<End, number> = { event: 3, arrival: 3, puzzle: 3, point: 2, thinking: 0, talk: -3 };

/** Our own score and the model's word together. Without an answer, our score decides alone. */
export function bestStop(stops: Stop[], said?: Partial<Record<Letter, End>>): Stop {
  const worth = (i: number) => (said ? WORTH[said[LETTERS[i] ?? 'a'] ?? 'thinking'] : 0);
  return bestOf(stops.map((stop, i) => ({ ...stop, score: stop.score + worth(i) })));
}

/* Once for a section */

/** The more there is to tell, the more scenes. */
const WORDS_A_SCENE = 160;
const FEWEST_SCENES = 3;
const MOST_SCENES = 5;

/** Everything a telling of this text needs. `people` are all of the book. */
export async function prepareSection(
  ask: AskModel,
  n: number,
  paragraphs: string[][],
  people: Person[],
): Promise<{ cue: Cue; stage: Stage }> {
  const text = paragraphs.flat().join(' ');
  const count = Math.round(countWords(text) / WORDS_A_SCENE);
  const pieces = piecesOf(paragraphs, Math.min(MOST_SCENES, Math.max(FEWEST_SCENES, count)));
  const here = peopleIn(text, people);
  const happens = await ask(`scenes-${n}`, whatHappens(pieces, here));
  const scenes = pieces.map((piece, i) =>
    sceneOf(`scene_${i + 1}`, piece, happens?.[`piece_${i + 1}`], here),
  );

  // Together, because neither needs the other.
  const [invitation, heard] = await Promise.all([
    ask(`invite-${n}`, howToInvite(scenes)),
    ask(`words-${n}`, wordsToHear(scenes)),
  ]);
  const fromText = keywordsFrom(pieces);
  const keywords = scenes.map(({ id, casting }, i) => {
    const thing = casting.thing?.words ?? [];
    return withoutRepeats([...(wordsIn(heard?.[id]) ?? fromText[i] ?? []), ...thing]);
  });
  const castings = scenes.map(({ id, casting }) => withWords(casting, heard?.[id]));

  const cue: Cue = {
    last: lastOf(paragraphs),
    start: startFrom(invitation?.start_english, invitation?.start_hindi) ?? START,
    question: questionFor(n, invitation?.about),
    names: namesFor(here, text, people),
    scenes: scenes.map(({ id, when }, i): SceneWords => ({ id, when, keywords: keywords[i] ?? [] })),
  };
  return { cue, stage: stageOf(castings, (person) => wordsFor(person, here), here, people) };
}

type Scene = { id: string; when: string; casting: Casting };

/** One plain sentence. Longer than this it is no summary. */
const LONGEST_WHEN = 40;

function sceneOf(id: string, piece: string, said: Happening | undefined, people: Person[]): Scene {
  const when = said?.when.replace(/\s+/g, ' ').trim() ?? '';
  const isGood = when !== '' && isWrittenIn('en', when) && countWords(when) <= LONGEST_WHEN;
  const chosen = [said?.first, said?.second].flatMap((who) => people.find((one) => one.id === who) ?? []);
  const [first, second] = asNamed(when, [...new Set(chosen)], people);
  const thing = said?.thing_in_english.trim().toLowerCase() ?? 'none';
  return {
    id,
    when: isGood ? when : beginningOf(piece),
    casting: {
      scene: id,
      first,
      second,
      doing: said?.doing ?? 'waits',
      thing: thing !== 'none' && isThing(thing) ? { name: thing, words: thing.split(/[ -]/) } : undefined,
    },
  };
}

const apart = (words: string) =>
  words
    .normalize('NFC')
    .split(/[,،;]/)
    .map((word) => word.trim())
    .filter((word) => bare(word).length > 1)
    .slice(0, 6);

/** Undefined when there are none in one of the three. */
function wordsIn(heard: WordsToHear | undefined): string[] | undefined {
  const lists = heard ? [apart(heard.english), apart(heard.hindi), apart(heard.hindi_in_latin)] : [];
  return lists.length > 0 && lists.every((words) => words.length > 0) ? lists.flat() : undefined;
}

/** A word that begins with another would count twice. */
const withoutRepeats = (words: string[]): string[] => {
  const all = [...new Set(words.map(bare))];
  return all.filter((word) => !all.some((other) => other !== word && word.startsWith(other)));
};

/** The thing comes on in Hindi too, when the model has given its English word a Hindi one. */
function withWords(casting: Casting, heard: WordsToHear | undefined): Casting {
  const { thing } = casting;
  if (!thing || !heard) return casting;
  const at = apart(heard.english).findIndex((word) => thing.words.includes(word.toLowerCase()));
  const same = at < 0 ? [] : [apart(heard.hindi)[at], apart(heard.hindi_in_latin)[at]];
  return {
    ...casting,
    thing: { ...thing, words: [...thing.words, ...same.filter((word) => word !== undefined)] },
  };
}

/** The writer's own last sentence, in the language of the book until someone translates it. */
export function lastOf(paragraphs: string[][]): Both {
  const text =
    paragraphs
      .at(-1)
      ?.findLast((sentence) => sentence.trim() !== '')
      ?.trim() ?? '';
  const [opens, closes] = [text.lastIndexOf('“'), text.lastIndexOf('”')];
  // It may be the end of a longer speech.
  const last = closes >= 0 && !text.includes('“') ? `“${text}` : opens > closes ? `${text}”` : text;
  return { hi: last, en: last };
}

const LONGEST_START = 14;

/** One line in two languages, or none. It ends in “…”, so that people go on from there. */
function startFrom(en = '', hi = ''): Both | undefined {
  const [english, hindi] = [en, hi].map((text) =>
    text
      .normalize('NFC')
      .replace(/\s*[–—]\s*/g, ', ')
      .replaceAll("'", '’')
      .replaceAll('"', '')
      .replace(/\s+/g, ' ')
      .replace(/[\s.…।,]+$/, '')
      .trim(),
  ) as [string, string];
  const isGood = isWrittenIn('en', english) && isWrittenIn('hi', hindi);
  const isShort = [english, hindi].every((text) => text && countWords(text) <= LONGEST_START);
  return isGood && isShort ? { en: `${english}…`, hi: `${hindi}…` } : undefined;
}

const MOST_NAMES = 10;

/** For speech to text, which gets them wrong otherwise. When nobody is named here, everyone in the book may come up. */
function namesFor(here: Person[], text: string, everyone: Person[]): string[] {
  const namesOf = (people: Person[]) =>
    people.filter((person) => !isNarrator(person)).flatMap(({ latin, hindi }) => [latin, hindi]);
  const names = [namesOf(here), namesIn(text), namesOf(everyone)].find((some) => some.length > 0) ?? [];
  return [...new Set(names)].slice(0, MOST_NAMES);
}
