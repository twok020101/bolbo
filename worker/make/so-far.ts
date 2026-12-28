import type { SoFarSaid } from '../../shared/api.ts';
import { type Book, chapterOf, type Section, type Spot, sectionOf } from '../../shared/book.ts';
import type { Language } from '../../shared/languages.ts';
import { paragraphsOf } from '../../shared/sections.ts';
import { isUpload } from '../../shared/upload.ts';
import type { Bindings, Person } from '../env.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, priceFor } from '../paid/index.ts';
import { MODELS } from '../paid/sarvam.ts';
import { spoken } from '../prompts/recall.ts';
import { inOneText, type SoFar, whatHappened } from '../prompts/so-far.ts';
import { Refused } from '../refused.ts';
import { cueOf, loadChapter } from '../stories.ts';
import { askInTurn } from './ask.ts';
import { inOwnLetters } from './letters.ts';
import { talkWork, voiceOf } from './meet.ts';
import { voiceFor } from './narrator.ts';
import { canBeTold } from './prepare.ts';
import { withQuotes } from './quotes.ts';
import { retoldText, sectionText } from './section.ts';
import { askAbout, check, kindOf, startOf } from './tellable.ts';

/**
 * The story so far, for someone who comes back to a book. Only from what stands before their page, so it can't give
 * anything away. Everyone who stopped at the same paragraph gets the same.
 */

/** Tried on both: 105B mixed up fewer people in English and Hindi. The one for talks wrote better in the others. */
const tellersIn = (lang: Language) => (lang === 'en' || lang === 'hi' ? MODELS : MODELS.toReversed());

/** Raised when the question changes. */
const EDITION = 1;
/** So many sections, with the one they are in. What was read long before that comes from our own summary. */
const SECTIONS = 6;
/** In letters. What was read last matters most. */
const MOST_READ = 30_000;
/** The last lines, in letters. */
const LAST = 700;
/** With fewer letters than this there is nothing to tell yet. */
const LEAST = 200;

/** The paragraphs before `at`, as someone reads them who has the page in `lang`. */
async function readBefore(
  env: Bindings,
  me: string,
  book: Book,
  here: Section,
  at: Spot,
  lang: Language,
): Promise<string[]> {
  const end = book.sections.indexOf(here) + 1;
  const sections = await Promise.all(
    book.sections
      .slice(Math.max(0, end - SECTIONS), end)
      .map(({ n }) =>
        book.lang
          ? sectionText(env, me, book.id, n)
          : retoldText(env, me, book.id, n, lang === 'hi' ? 'hi' : 'en'),
      ),
  );
  return sections
    .flatMap((section) => {
      if (!section) return [];
      return section.n === here.n
        ? section.blocks.slice(0, Math.max(0, at[0] - section.from[0]))
        : section.blocks;
    })
    .map((sentences) => sentences.join('').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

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
  const paragraphs = await readBefore(env, me.id, book, here, at, lang);
  const read = paragraphs.join('\n').slice(-MOST_READ);
  if (read.length < LEAST) return;
  const work = talkWork(env, me, book.id);
  if (!(await mayBeRetold(work, book, here))) return;

  const first = book.sections[Math.max(0, book.sections.indexOf(here) + 1 - SECTIONS)];
  const earlier = first && (await cueOf(env, book.id, first.n))?.soFar?.en;
  const question = whatHappened(book.title.en, { earlier, read, last: read.slice(-LAST) }, lang);
  const { MEDIA } = env;
  const text = question.system + JSON.stringify(question.said);
  const name = `said-so-far-${lang}-${EDITION}-${await hashed(text)}` as const;
  const aloud = `${name}-aloud` as const;
  const before = (await readBookFile(MEDIA, book.id, aloud)) as SoFarSaid | null;
  if (before) return before;

  const told = await askInTurn(
    work,
    name,
    question,
    async () => (await readBookFile(MEDIA, book.id, name)) as SoFar | null,
    async (answer) => (await saveBookFile(MEDIA, book.id, name, answer)) as SoFar,
    priceFor(text.length, question.tokens),
    tellersIn(lang),
  );
  const says = withQuotes(inOwnLetters(lang, spoken(inOneText(told))));
  const speaker = voiceFor(book.id, lang);
  const sound = await voiceOf(
    work,
    `so-far-${crypto.randomUUID()}`,
    { voice: { hi: speaker, en: speaker } },
    says,
    lang,
  );
  if (!sound) return { says, lang };
  return (await saveBookFile(MEDIA, book.id, aloud, { says, lang, sound })) as SoFarSaid;
}
