import type { Recall, Recalled } from '../../shared/api.ts';
import type { Book } from '../../shared/book.ts';
import { guestsAt } from '../../shared/guests.ts';
import type { Language } from '../../shared/languages.ts';
import type { Guest } from '../../shared/story.ts';
import type { Bindings, Person } from '../env.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { priceFor } from '../paid/index.ts';
import { isInDanger, SURE_OF_DANGER } from '../prompts/meet.ts';
import {
  type Asking,
  type Both,
  isItStillThere,
  linesOf,
  SURE_THEY_KNEW,
  spoken,
  whatIsStillThere,
} from '../prompts/recall.ts';
import { guestsOf } from '../stories.ts';
import { askInTurn } from './ask.ts';
import { inOwnLetters } from './letters.ts';
import { asksPrism, care, talkWork, voiceOf } from './meet.ts';
import { withQuotes } from './quotes.ts';
import { retoldText, sectionText } from './section.ts';

/**
 * What a reader still remembers of a section. The questions, the answers and their voices are made once for everyone.
 * What the reader says is kept nowhere: the phone remembers only when to ask again.
 */

/** Raised when the question changes, so that everything is asked anew. */
const EDITION = 1;

type Asked = Asking & { guest: Guest; text: string; name: string };

/** Undefined when there is no such section, or nobody in it to ask. That is so in every book that someone brought. */
async function askedAbout(
  env: Bindings,
  me: Person,
  book: Book,
  n: number,
  lang: Language,
  which: number,
): Promise<Asked | undefined> {
  const section = book.lang
    ? await sectionText(env, me.id, book.id, n)
    : await retoldText(env, me.id, book.id, n, lang === 'hi' ? 'hi' : 'en');
  const [guest] = guestsAt(guestsOf(book.id), n);
  if (!section || !guest) return;
  const lines = linesOf(section.blocks);
  const question = whatIsStillThere(guest, book.title.en, lines, lang);
  const name =
    `said-recall-${lang}-${EDITION}-${await hashed(question.system + JSON.stringify(question.said))}` as const;
  const { MEDIA } = env;
  const both = await askInTurn(
    talkWork(env, me, book.id),
    name,
    question,
    async () => (await readBookFile(MEDIA, book.id, name)) as Both | null,
    async (answer) => (await saveBookFile(MEDIA, book.id, name, answer)) as Both,
    priceFor(question.system.length + JSON.stringify(question.said).length, question.tokens),
  );
  const one = which === 1 ? both.first : both.second;
  const say = (words: string) => withQuotes(inOwnLetters(lang, spoken(words)));
  return {
    guest,
    asks: say(one.asks),
    tells: say(one.tells),
    line: one.line,
    text: lines[one.line - 1] ?? '',
    name: `${name}-${which}`,
  };
}

export async function recall(...where: Parameters<typeof askedAbout>): Promise<Recall | undefined> {
  const [env, me, book, , lang] = where;
  const asked = await askedAbout(...where);
  if (!asked) return;
  const { guest, asks, tells, text: line, name } = asked;
  const file = `${name}-aloud` as `said-${string}`;
  const before = (await readBookFile(env.MEDIA, book.id, file)) as Recall | null;
  if (before) return before;
  const work = talkWork(env, me, book.id);
  const [question, answer] = await Promise.all(
    [asks, tells].map((text) => voiceOf(work, `talk-${crypto.randomUUID()}`, guest, text, lang)),
  );
  if (!question || !answer) return { asks, tells, line };
  const made: Recall = { asks, tells, line, sound: { asks: question, tells: answer } };
  await saveBookFile(env.MEDIA, book.id, file, made);
  return made;
}

/** Without Prism nobody knows whether they knew it, so it comes back tomorrow. */
export async function check(
  ...[env, me, book, n, lang, which, said]: [...Parameters<typeof askedAbout>, said: string]
): Promise<Recalled | undefined> {
  const asked = await askedAbout(env, me, book, n, lang, which);
  if (!asked) return;
  const work = talkWork(env, me, book.id);
  const turn = `talk-${crypto.randomUUID()}`;
  const { asks, tells } = asked;
  const found = await asksPrism(
    work,
    `${turn}:recall`,
    { asked: asks, right_answer: tells, reader_said: said },
    { ...isItStillThere, ...isInDanger },
  );
  const [knew = 0, danger = 0] = found ?? [];
  if (danger >= SURE_OF_DANGER) return { knew: false, care: await care(work, turn, lang) };
  return { knew: knew >= SURE_THEY_KNEW };
}
