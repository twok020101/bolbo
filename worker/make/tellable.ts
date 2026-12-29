import type { Prepared } from '../../shared/api.ts';
import { type Block, type Book, chapterOf, type Section } from '../../shared/book.ts';
import { paragraphsIn, paragraphsOf } from '../../shared/sections.ts';
import { type Cue, EMPTY_STAGE, type Person, type Stage } from '../../shared/story.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, paid, priceFor } from '../paid/index.ts';
import { chances } from '../paid/sarvam.ts';
import { type AskModel, isItForTelling } from '../prompts/book.ts';
import type { Question } from '../prompts.ts';
import { orNull, Refused } from '../refused.ts';
import { askInTurn } from './ask.ts';
import { peopleOf } from './characters.ts';
import { canBeTold, hasMadeUpPeople, prepareSection, sortBook } from './prepare.ts';

/**
 * Makes one section of an uploaded book tellable, when its owner wants to tell it. Every answer is paid for once and
 * kept. What has none gets something simpler from simpler.ts, so nobody has to wait until a model works again.
 */

/** They are looking at an empty screen. After this long nothing more is asked. In milliseconds. */
const PATIENCE = 15_000;
/** Far more than a section of ours has. Whoever sends us a longer one can't make us pay for it. */
const MOST_LETTERS = 20_000;

/** `blocks` are those of its chapter. */
export async function makeTellable(
  work: BookWork,
  book: Book,
  section: Section,
  blocks: Block[],
): Promise<Prepared> {
  const { MEDIA } = work.env;
  const { n } = section;
  const before = await readBookFile(MEDIA, book.id, `cue-${n}`);
  if (before) return prepared(before, await readBookFile(MEDIA, book.id, `stage-${n}`));

  const text = startOf(paragraphsOf(book, section, blocks));
  if (text.length === 0) throw new Refused('bad', 'nothing to tell');

  const ask = askAbout(work);
  // All at once, as someone is waiting. A book without made-up people asks for them in vain.
  const [{ sorted, isSure }, checked, found] = await Promise.all([
    kindOf(work, ask, book, blocks),
    check(work, n, text).catch(orNull),
    peopleFor(work, ask, chapterOf(n), blocks),
  ]);
  if (!canBeTold(sorted)) return { tellable: false, all: isSure };
  if (checked?.holy) return { tellable: false, all: false };

  const onlyFamily = checked?.harmful === true;
  const people = hasMadeUpPeople(sorted) && !onlyFamily ? found : [];
  const { cue, stage } = await prepareSection(onlyFamily ? askNobody : ask, n, text, people);
  // Without a check nobody knows whether puppets belong there.
  const ready = checked && !onlyFamily ? await saveBookFile(MEDIA, book.id, `stage-${n}`, stage) : null;
  // Last, because from then on it can be told.
  const saved = onlyFamily ? { ...cue, onlyFamily } : cue;
  return prepared(await saveBookFile(MEDIA, book.id, `cue-${n}`, saved), ready);
}

const prepared = ({ start, question, onlyFamily }: Cue, stage: Stage | null): Prepared => ({
  tellable: true,
  start,
  question,
  stage: stage ?? EMPTY_STAGE,
  onlyFamily: onlyFamily === true,
});

/** As much of it as we ask about. */
export function startOf(paragraphs: string[][]): string[][] {
  let letters = 0;
  return paragraphs
    .map((sentences) =>
      sentences.filter((sentence) => {
        letters += sentence.length;
        return letters <= MOST_LETTERS;
      }),
    )
    .filter((sentences) => sentences.length > 0);
}

/* What we know of the book, and of this section */

/**
 * Its first page may still be on its way. Then we judge by this chapter, for this once: a psalm in a novel must not
 * close the novel.
 */
export async function kindOf(work: BookWork, ask: AskModel, book: Book, blocks: Block[]) {
  const { MEDIA } = work.env;
  const before = await readBookFile(MEDIA, book.id, 'kind');
  if (before) return { sorted: before, isSure: true };
  const first = await readBookFile(MEDIA, book.id, 'chapter-1');
  const sorted = await sortBook(ask, book, first?.blocks ?? blocks);
  if (first && sorted.kind !== 'unclear') await saveBookFile(MEDIA, book.id, 'kind', sorted);
  return { sorted, isSure: first !== null };
}

/** Nobody is asked about a chapter twice, and everyone keeps their place in the list. */
export async function peopleFor(
  work: BookWork,
  ask: AskModel,
  chapter: number,
  blocks: Block[],
): Promise<Person[]> {
  const { MEDIA } = work.env;
  const before = (await readBookFile(MEDIA, work.book, 'people')) ?? { in: [], all: [] };
  if (before.in.includes(chapter)) return before.all;
  const { asks, hasFailed } = watched(ask);
  const all = await peopleOf(asks, chapter, paragraphsIn(blocks), before.all);
  // Nobody was found because nobody looked. The next one who asks tries again.
  if (!hasFailed()) await saveBookFile(MEDIA, work.book, 'people', { in: [...before.in, chapter], all });
  return all;
}

/** `holy` is only for reading. What is `harmful` stays in the family, and no puppet plays it. */
export type Checked = { holy: boolean; harmful: boolean };

/** From this chance of a yes we believe it. A video has a check of its own before everyone can see it. */
const LIKELY = 0.5;

/** Refuses when Prism gives no answer: then nobody knows whether it is holy. */
export function check(work: BookWork, n: number, text: string[][]): Promise<Checked> {
  const { MEDIA } = work.env;
  const name = `check-${n}` as const;
  const section = text.map((sentences) => sentences.join('')).join('\n');
  const letters = section.length + JSON.stringify(isItForTelling).length;
  return paid(work, {
    name,
    price: priceFor(letters, 100),
    saved: () => readBookFile(MEDIA, work.book, name),
    run: async (ticket) => {
      const [religious = 0, ...others] = await chances(ticket, { section }, isItForTelling);
      return saveBookFile(MEDIA, work.book, name, {
        holy: religious >= LIKELY,
        harmful: others.some((chance) => chance >= LIKELY),
      });
    },
  });
}

/* Asking 105B */

const askNobody: AskModel = async () => null;

/** The same, and whether a question got no answer. */
export function watched(ask: AskModel): { asks: AskModel; hasFailed: () => boolean } {
  let failed = false;
  return {
    async asks(step, question) {
      const answer = await ask(step, question);
      failed ||= answer === null;
      return answer;
    },
    hasFailed: () => failed,
  };
}

export function askAbout(work: BookWork): AskModel {
  const { MEDIA } = work.env;
  const until = Date.now() + PATIENCE;
  return async <T>(step: string, question: Question<T>) => {
    if (Date.now() > until) return null;
    const { system, said, tokens } = question;
    const text = JSON.stringify(said);
    const name = `said-${step}-${await hashed(text)}` as const;
    return askInTurn(
      work,
      name,
      question,
      async () => (await readBookFile(MEDIA, work.book, name)) as T | null,
      async (answer) => (await saveBookFile(MEDIA, work.book, name, answer)) as T,
      priceFor(system.length + text.length, tokens),
    ).catch(orNull);
  };
}
