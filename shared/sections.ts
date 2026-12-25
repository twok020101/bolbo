import {
  type Block,
  type Book,
  type Chapter,
  chapterOf,
  compareSpots,
  type Section,
  type Spot,
  sectionsIn,
  sentencesOf,
} from './book.ts';
import { countWords } from './sentences.ts';

/**
 * Finds where a chapter can stop so that someone can tell what they have read. No AI: this scores a few places around
 * each cut, and the best one is used until a model picks another of them.
 */

export type Kind = 'story' | 'children' | 'ideas' | 'poems';

/** How many words are read before it is someone's turn, in each kind of book. */
export const SECTION_WORDS: Record<Kind, number> = { story: 900, children: 600, ideas: 800, poems: 250 };
/** In a long story people want to get on. */
const LONG_STORY = { from: 80_000, words: 1500 };

/** `bookWords` is the length of the whole book. A book is a story until we know better. */
export const sectionWords = (bookWords: number, kind: Kind = 'story'): number =>
  kind === 'story' && bookWords > LONG_STORY.from ? LONG_STORY.words : SECTION_WORDS[kind];

/** A place where one section could end and the next one start. */
export type Stop = {
  /** Where the next section would start. */
  from: Spot;
  /** Words of the chapter before it. */
  words: number;
  /** Higher is better. About 3 is good. */
  score: number;
};

/** The places for one cut, in the order they are read: up to four, or the one where the writer paused. */
export type Cut = { chapter: number; stops: Stop[] };

const MOST_STOPS = 4;
/** Two places nearer than this, in words, are no choice. */
const APART = 40;
/** How far from the middle a cut may be, as a part of a section: at first, and when nothing there is good. */
const NEAR = 0.3;
const FAR = 0.42;
const GOOD = 3;
/** The writer's own pause is used unless a section would be shorter than this part of the usual length. */
const SHORTEST = 0.5;

/** Cuts a whole book. `cuts` has the other places, for a model to choose from. */
export function cutBook(chapters: Chapter[], target: number): { sections: Section[]; cuts: Cut[] } {
  const sections: Section[] = [];
  const cuts: Cut[] = [];
  for (const [i, { blocks }] of chapters.entries()) {
    const chapter = i + 1;
    const found = findCuts(blocks, target);
    cuts.push(...found.map((stops) => ({ chapter, stops })));
    sections.push(
      ...sectionsAt(
        chapter,
        blocks,
        found.map((stops) => bestOf(stops).from),
      ),
    );
  }
  return { sections, cuts };
}

export const bestOf = (stops: Stop[]): Stop => stops.reduce((a, b) => (b.score > a.score ? b : a));

/** The sections of a chapter that is cut at these places. */
export function sectionsAt(chapter: number, blocks: Block[], cuts: Spot[]): Section[] {
  const starts: Spot[] = [[0, 0], ...cuts.toSorted(compareSpots)];
  return starts.map((from, i) => ({
    n: chapter * 100 + i + 1,
    from,
    words: wordsBetween(blocks, from, starts[i + 1] ?? [blocks.length, 0]),
    tellable: false,
  }));
}

/** The sentences of each block between two places in a chapter. The first block is the one that `from` is in. */
export const sentencesBetween = (blocks: Block[], from: Spot, to: Spot): string[][] =>
  blocks
    .slice(from[0], to[0] + 1)
    .map((block, i) => sentencesOf(block).filter((_, j) => isBetween([from[0] + i, j], from, to)));

/** Not a heading, a pause or a picture. */
export const hasWords = ({ k }: Block) => k === 'p' || k === 'quote' || k === 'verse';

/** The sentences of each paragraph, without headings and pauses. */
export const paragraphsIn = (blocks: Block[], from: Spot = [0, 0], to: Spot = [blocks.length, 0]) =>
  sentencesBetween(blocks, from, to).filter((sentences, i) => {
    const block = blocks[from[0] + i];
    return sentences.length > 0 && block && hasWords(block);
  });

/** The same for one section, from the blocks of its chapter. Empty when there is nothing in it to tell. */
export function paragraphsOf(
  book: Pick<Book, 'sections'>,
  { n, from }: Section,
  blocks: Block[],
): string[][] {
  const next = sectionsIn(book, chapterOf(n)).find((section) => section.n === n + 1);
  return paragraphsIn(blocks, from, next?.from);
}

const wordsBetween = (blocks: Block[], from: Spot, to: Spot): number =>
  sentencesBetween(blocks, from, to)
    .flat()
    .reduce((sum, sentence) => sum + countWords(sentence), 0);

const isBetween = (spot: Spot, from: Spot, to: Spot) =>
  compareSpots(from, spot) <= 0 && compareSpots(spot, to) < 0;

/** The places for each cut in a chapter. Empty when the chapter is short enough. */
export function findCuts(blocks: Block[], target: number): Stop[][] {
  const places = placesIn(blocks);
  const all = wordsBetween(blocks, [0, 0], [blocks.length, 0]);
  const pauses: Place[] = [];
  let from = 0;
  for (const place of places) {
    const isRoom = Math.min(place.words - from, all - place.words) >= SHORTEST * target;
    if (!place.pause || !isRoom) continue;
    pauses.push(place);
    from = place.words;
  }
  const edges = [0, ...pauses.map(({ words }) => words), all];
  return edges.slice(1).flatMap((to, i) => {
    const pause = pauses[i];
    const inside = cutEvenly(places, edges[i] ?? 0, to, target);
    return pause ? [...inside, [stopAt(pause, scoreOf(pause))]] : inside;
  });
}

/** Cuts the words `from` to `to` into equal sections, each at the best place near its end. */
function cutEvenly(places: Place[], from: number, to: number, target: number): Stop[][] {
  const count = Math.round((to - from) / target);
  const inside = places.filter(({ words }) => words > from && words < to);
  const cuts: Stop[][] = [];
  for (let i = 1; i < count; i++) {
    const length = (to - from) / count;
    const middle = from + i * length;
    let stops = bestStops(inside, middle, NEAR * length);
    if (stops.length < 2 || bestOf(stops).score < GOOD) stops = bestStops(inside, middle, FAR * length);
    if (stops.length > 0) cuts.push(stops);
  }
  return cuts;
}

function bestStops(places: Place[], middle: number, room: number): Stop[] {
  const near = places.filter(({ words }) => Math.abs(words - middle) <= room);
  const paragraphs = near.filter(({ isParagraph }) => isParagraph);
  // Inside a paragraph only when paragraphs are too long to choose from.
  const scored = (paragraphs.length >= MOST_STOPS ? paragraphs : near)
    .map((place) => stopAt(place, scoreOf(place) - 2 * ((place.words - middle) / room) ** 2))
    .sort((a, b) => b.score - a.score);
  const stops: Stop[] = [];
  for (const stop of scored) {
    if (stops.length === MOST_STOPS) break;
    if (stops.every(({ words }) => Math.abs(words - stop.words) >= APART)) stops.push(stop);
  }
  return stops.sort((a, b) => a.words - b.words);
}

const stopAt = ({ from, words }: Place, score: number): Stop => ({
  from,
  words,
  score: Math.round(score * 10) / 10,
});

/** The start of a sentence, with what is needed to judge it. */
type Place = {
  from: Spot;
  words: number;
  /** A paragraph ends here, not only a sentence. */
  isParagraph: boolean;
  /** The writer paused here: a gap or a small heading. */
  pause?: 'gap' | 'heading';
  /** What has been read of the paragraph before it, and what comes next. */
  before: string;
  last: string;
  after: string;
  isVerse: boolean;
};

const isHeading = ({ k }: Block) => k === 'h2' || k === 'h3';

/** Every sentence that a section could start with. The first one of a chapter is none. */
function placesIn(blocks: Block[]): Place[] {
  const places: Place[] = [];
  let words = 0;
  let before = '';
  let last = '';
  /** A heading that belongs to the text after it, and the words in it. */
  let heading: { at: number; words: number } | undefined;
  let isGap = false;
  for (const [at, block] of blocks.entries()) {
    if (block.k === 'pic') continue;
    if (block.k === 'gap') {
      isGap = true;
      continue;
    }
    if (isHeading(block)) {
      heading ??= { at, words };
      words += countWords(block.t);
      continue;
    }
    // A verse is never cut.
    const isVerse = block.k === 'verse';
    const sentences = isVerse ? [block.t] : sentencesOf(block);
    for (const [i, sentence] of sentences.entries()) {
      const start = i === 0 ? { from: heading?.at ?? at, words: heading?.words ?? words } : undefined;
      if (before) {
        places.push({
          from: start ? [start.from, 0] : [at, i],
          words: start?.words ?? words,
          isParagraph: start !== undefined,
          pause: start && (heading ? 'heading' : isGap ? 'gap' : undefined),
          before,
          last,
          after: block.t.slice(block.s?.[i] ?? 0),
          isVerse,
        });
      }
      before = i === 0 ? sentence : before + sentence;
      last = sentence.trim();
      words += countWords(sentence);
    }
    before = before.trimEnd();
    heading = undefined;
    isGap = false;
  }
  return places;
}

/** Time or place has moved on. */
const JUMPS = [
  /^(?:the (?:next|following|same) |next (?:day|morning|evening)|one (?:day|morning|evening|night|afternoon)|that (?:day|night|evening|morning)|at (?:last|length|night|noon|dawn|sunset|daybreak|half|about|\w+ o.clock)|after|before long|as soon as|meanwhile|suddenly|presently|soon|later|once|when )/i,
  /^(?:it was (?:in|on|about|nearly|already|not until|now|late|early|a (?:cold|hot|fine|wild|bright|dark))|in the (?:morning|evening|afternoon|night|spring|summer|autumn|winter|meantime)|by (?:the|this) time|for (?:some|several|a|many|two|three) )/i,
  /^(?:on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|the \w+ (?:day|morning|of))|(?:two|three|four|some|several|a few|many) (?:days|weeks|months|years|hours|minutes)|an hour|half an hour)/i,
  /^(?:दूसरे दिन|अगले दिन|एक दिन|एक बार|एक रात|उस दिन|उसी दिन|इतने में|सहसा|अचानक|एकाएक|शाम|संध्या|सन्ध्या|सुबह|सवेरे|प्रात|रात|आधी रात|थोड़ी देर|कुछ (?:दिन|देर)|कई दिन|इसके बाद|उसके बाद|दोपहर|सालाना|तीसरे|जेठ|आख़िरकार)/,
  /^(?:একদিন|পরদিন|তাহার পরে|এমন সময়|হঠাৎ|সকাল|সন্ধ্যা|রাত্রি|কিছুদিন)/,
];
/** A turn in the story, but often only a step inside the same moment. */
const TURN =
  /^(?:then|now|so |thus|but |however|having|here |there |in short|फिर|अब |इधर|उधर|जब |आखिर|आख़िर|मगर|लेकिन|इस तरह|তার পর|যখন|আজ )/i;
/** It points back at who or what was just there. */
const CARRIES_ON =
  /^(?:(?:he|she|it|they|this|these|that|those|his|her|as (?:he|she|they)|just (?:then|as))\b|वह |वे |उसने|उन्होंने|उसका|उसकी|उसके|यह |इस पर|সে |তাহার|এই)/i;
/** "The Origin of Rain. — When the sun" */
const RUN_IN_HEADING = /^[A-Z][^.“]{4,90}\.\s?—/;
const OPENING_MARKS = /^["“‘'«—–\s]+/;
const QUOTATION = /["“”«»]|(?:^|\s)[‘']/;
/** Hindi and Bengali often have talk without quotation marks: "होरी बोला—…", "मीर—अरे, जाइए न।" */
const SAID = /(?:बोल|कह|पूछ|जवाब|उत्तर|चिल्ला|বলিল|কহিল)[^।]{0,40}[-–—]|^\S+(?:\s\S+)?\s?[–—]/;

const isTalk = (text: string) => QUOTATION.test(text) || (/[\u0900-\u09ff]/.test(text) && SAID.test(text));

/** One speaker over many paragraphs: each opens with “ and only the last one closes. That is a telling, not talk. */
const isLongTelling = (text: string) =>
  !/^[“"]?\s?‘/.test(text) && text.lastIndexOf('“') > text.lastIndexOf('”');

const count = (text: string, mark: RegExp) => text.match(mark)?.length ?? 0;

/** Someone is still speaking. */
const isInQuotation = (text: string) =>
  count(text, /“/g) > count(text, /”/g) ||
  count(text, /"/g) % 2 === 1 ||
  (/[\u0900-\u09ff]/.test(text) && count(text, /['‘’]/g) % 2 === 1);

function scoreOf({ isParagraph, pause, before, last, after, isVerse }: Place): number {
  let score = isParagraph ? 2 : 0;
  if (pause) score += pause === 'heading' ? 7 : 6;

  const isTelling = isParagraph && isLongTelling(before);
  const next = isTelling ? after.replace(OPENING_MARKS, '') : after;
  if (JUMPS.some((jump) => jump.test(next))) score += 3;
  else if (TURN.test(next)) score += 1;
  if (CARRIES_ON.test(next)) score -= 1.5;
  if (RUN_IN_HEADING.test(after)) score += 5;

  // How it ends: a question or a cry makes people want to tell, and so does a short, dry sentence.
  if (/[?!…]$/.test(last)) score += 1.5;
  else if (/[?!…]["”’']+$/.test(last)) score += 0.5;
  if (countWords(last) <= 9 && !isTalk(last) && !/[”’"']$/.test(last)) score += 1;
  if (/[,:;–—-]["”’']*$/.test(last)) score -= 8;

  const wasTalk = !isTelling && isTalk(isParagraph ? before : last);
  const isNextTalk = !isTelling && (OPENING_MARKS.test(after) || isTalk(after.slice(0, 80)));
  if (wasTalk && isNextTalk) score -= 4;
  else if (isNextTalk) score -= 1.5;
  else if (wasTalk && isParagraph && OPENING_MARKS.test(before) && countWords(before) < 25) score -= 1.5;
  if (isVerse) score -= 4;
  if (!isParagraph && isInQuotation(before)) score -= 6;
  return score;
}
