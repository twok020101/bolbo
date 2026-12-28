import type { SoFarSaid } from '../../shared/api.ts';
import {
  type Book,
  chapterOf,
  type Section,
  type Spot,
  sectionOf,
  sentencesOf,
  storyUntil,
} from '../../shared/book.ts';
import type { Language } from '../../shared/languages.ts';
import { blockOf } from '../../shared/retold.ts';
import { paragraphsOf } from '../../shared/sections.ts';
import { isUpload } from '../../shared/upload.ts';
import type { Bindings, Person } from '../env.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, priceFor } from '../paid/index.ts';
import { MODELS } from '../paid/sarvam.ts';
import { spoken } from '../prompts/recall.ts';
import {
  inOneText,
  isItRight,
  isToldByI,
  isWorthHearing,
  lastFew,
  type Pages,
  pagesOf,
  whatMattered,
} from '../prompts/so-far.ts';
import { orNull, Refused } from '../refused.ts';
import { cueOf, loadChapter } from '../stories.ts';
import { askInTurn } from './ask.ts';
import { inOwnLetters } from './letters.ts';
import { asksPrism, talkWork, voiceOf } from './meet.ts';
import { voiceFor } from './narrator.ts';
import { canBeTold } from './prepare.ts';
import { withQuotes } from './quotes.ts';
import { retoldText, sectionText } from './section.ts';
import { askAbout, check, kindOf, startOf } from './tellable.ts';
import { translateSection } from './translate.ts';

/**
 * The story so far, for someone who comes back to a book. Only from what stands before their page, so it can't give
 * anything away. Everyone who stopped at the same place gets the same.
 */

/** Raised when the question changes. */
const EDITION = 2;
/** So many sections of a book that someone brought, the one they are in as well, each in one sentence. */
const SECTIONS = 4;

/** Not a holy text, which is only read. Our own shelf has none. */
export async function mayBeRetold(work: BookWork, book: Book, here: Section): Promise<boolean> {
  if (!isUpload(book.id)) return true;
  const chapter = await loadChapter(work.env, book.id, chapterOf(here.n));
  if (!chapter) return false;
  const [{ sorted }, checked] = await Promise.all([
    kindOf(work, askAbout(work), book, chapter.blocks),
    check(work, here.n, startOf(paragraphsOf(book, here, chapter.blocks))),
  ]);
  if (!checked) throw new Refused('failed', 'not checked');
  return canBeTold(sorted) && !checked.holy;
}

/**
 * What people wrote about the last sections they finished, and checked. 105B only translates it. Undefined in a book that
 * someone brought, and in the first section of a story.
 */
async function inOurWords(
  work: BookWork,
  book: Book,
  finished: Section[],
  lang: Language,
): Promise<string | undefined> {
  const cues = await Promise.all(finished.map(({ n }) => cueOf(work.env, book.id, n)));
  const ours = lastFew(cues.flatMap((cue) => cue?.soFar ?? []));
  if (!ours.length) return;
  if (lang === 'hi' || lang === 'en') return ours.map((told) => told[lang]).join(' ');
  const blocks = ours.map(({ en }) => sentencesOf(blockOf(en, 'en')));
  const n = finished.at(-1)?.n ?? 0;
  const said = await translateSection(work, { book, n, from: [0, 0], blocks }, lang);
  if (said.left.length) throw new Refused('failed', 'not all of it was translated');
  return said.blocks.flat().join(' ');
}

/** The sections of this story that they have read to the end. On the page after a section that is this one as well. */
async function finishedBefore(
  env: Bindings,
  me: Person,
  book: Book,
  here: Section,
  at: Spot,
  lang: Language,
): Promise<Section[]> {
  const text = book.lang
    ? await sectionText(env, me.id, book.id, here.n)
    : await retoldText(env, me.id, book.id, here.n, lang === 'hi' ? 'hi' : 'en');
  const isOver = text && at[0] - text.from[0] >= text.blocks.length;
  return storyUntil(book, here.n).filter(({ n }) => n < here.n || isOver);
}

/** The paragraphs before `at` of the last sections, each section by itself. */
async function readBefore(
  env: Bindings,
  me: Person,
  book: Book,
  here: Section,
  at: Spot,
): Promise<string[][]> {
  const sections = await Promise.all(
    storyUntil(book, here.n)
      .slice(-SECTIONS)
      .map(({ n }) => sectionText(env, me.id, book.id, n)),
  );
  return sections
    .flatMap((section) => section ?? [])
    .map(({ n, from, blocks }) =>
      (n === here.n ? blocks.slice(0, Math.max(0, at[0] - from[0])) : blocks)
        .map((sentences) => sentences.join('').replace(/\s+/g, ' ').trim())
        .filter(Boolean),
    );
}

/** Tried on both: 105B mixed up fewer people in English and Hindi. The one for talks wrote better in the others. */
const tellersIn = (lang: Language) => (lang === 'en' || lang === 'hi' ? MODELS : MODELS.toReversed());

/** What mattered in a few pages, if Prism finds right what one of the models says. */
async function momentOf(
  work: BookWork,
  step: string,
  book: Book,
  pages: Pages,
  lang: Language,
  byI: boolean,
): Promise<string | undefined> {
  const question = whatMattered(book.title.en, pages, lang, byI);
  const price = priceFor(question.system.length + JSON.stringify(question.said).length, question.tokens);
  for (const model of tellersIn(lang)) {
    const found = await askInTurn(
      work,
      step,
      question,
      async () => null,
      async (moment) => moment,
      price,
      [model],
    ).catch(orNull);
    if (!found) continue;
    const state = { lines: [...pages.before, ...pages.lines].join('\n'), sentence: found.says };
    const numbers = await asksPrism(work, `${step}:${model}:right`, state, isItRight);
    if (numbers && isWorthHearing(numbers)) return inOwnLetters(lang, spoken(found.says));
  }
}

/** The last sections of a book that someone brought. Refuses when nothing right was said of any. */
async function inItsWords(work: BookWork, book: Book, read: string[][], lang: Language): Promise<string> {
  const turn = `so-far-${crypto.randomUUID()}`;
  const byI = isToldByI(read.flat().join('\n'));
  const moments = await Promise.all(
    pagesOf(read).map((pages, i) => momentOf(work, `${turn}:${i}`, book, pages, lang, byI)),
  );
  const says = inOneText(moments.filter((moment) => moment !== undefined));
  if (!says) throw new Refused('failed', 'nothing right was said');
  return says;
}

/** Undefined where there is nothing to tell: at the beginning, and in a holy text, which is only read. */
export async function soFar(
  env: Bindings,
  me: Person,
  book: Book,
  n: number,
  at: Spot,
  lang: Language,
): Promise<SoFarSaid | undefined> {
  const here = sectionOf(book, n);
  if (!here) return;
  const work = talkWork(env, me, book.id);
  if (!isUpload(book.id)) {
    const says = await inOurWords(work, book, await finishedBefore(env, me, book, here, at, lang), lang);
    return says ? aloud(work, book, says, lang) : undefined;
  }
  const read = await readBefore(env, me, book, here, at);
  if (!pagesOf(read).length || !(await mayBeRetold(work, book, here))) return;
  const name = `said-so-far-${lang}-${EDITION}-${await hashed(JSON.stringify(read))}` as const;
  const before = (await readBookFile(env.MEDIA, book.id, name)) as SoFarSaid | null;
  const { says } = before ?? {
    says: withQuotes(await inItsWords(work, book, read, lang)),
  };
  if (!before) await saveBookFile(env.MEDIA, book.id, name, { says, lang });
  return aloud(work, book, says, lang);
}

/** Without its sound when the voice fails. Then the next one who asks gets it. */
async function aloud(work: BookWork, book: Book, says: string, lang: Language): Promise<SoFarSaid> {
  const { MEDIA } = work.env;
  const speaker = voiceFor(book.id, lang);
  const name = `said-so-far-${lang}-${EDITION}-${await hashed(speaker + says)}-aloud` as const;
  const before = (await readBookFile(MEDIA, book.id, name)) as SoFarSaid | null;
  if (before) return before;
  const step = `so-far-${crypto.randomUUID()}`;
  const sound = await voiceOf(work, step, { voice: { hi: speaker, en: speaker } }, says, lang);
  if (!sound) return { says, lang };
  return (await saveBookFile(MEDIA, book.id, name, { says, lang, sound })) as SoFarSaid;
}
