import { TRANSLATED_SINCE } from '../../shared/consent.ts';
import type { Language } from '../../shared/languages.ts';
import type { Subtitles, Telling, Word } from '../../shared/telling.ts';
import { type TellingRow, today } from '../db/common.ts';
import { removeIfGone } from '../delete.ts';
import type { Bindings } from '../env.ts';
import { readJson, writeJsonOnce } from '../files.ts';
import { PRICE } from '../paid/index.ts';
import { askInLines } from '../paid/sarvam.ts';
import { howToCaption, type InTurn } from '../prompts.ts';
import { orNull, Refused } from '../refused.ts';
import { cueOf } from '../stories.ts';
import { askInTurn } from './ask.ts';
import { withQuotes } from './quotes.ts';
import { between, splitSentences, spread, textOf } from './sentences.ts';

/** A telling's captions in another language. 105B translates them once, for everyone who watches it. */

/** Long enough for nearly every sentence, and still close to the voice. */
const MOST_WORDS = 24;

/** Most people read one of these, so they are ready before anyone watches. */
const AT_ONCE: Language[] = ['hi', 'en'];

export const isToldIn = (telling: Telling, lang: Language) => telling.lang.startsWith(`${lang}-`);

export const savedSubtitles = (env: Bindings, id: string, lang: Language) =>
  readJson(env.MEDIA, id, `subtitles-${lang}`);

/** Not when it has no words, or when its teller agreed before we told them that others would read theirs. */
export const isReadable = ({ words }: Telling, consent: number) =>
  consent >= TRANSLATED_SINCE && words.some(({ w }) => hasWords(w));

export async function makeSubtitles(env: Bindings, row: TellingRow, lang: Language): Promise<Subtitles> {
  const telling = await readJson(env.MEDIA, row.id, 'telling');
  if (!telling || !isReadable(telling, row.consent) || isToldIn(telling, lang)) throw new Refused('gone');
  const lines = sentencesOf(telling);
  const spoken = lines.flat().map(textOf).filter(hasWords);

  const names = (await cueOf(env, telling.story, telling.part))?.names ?? [];
  const name = `subtitles-${lang}` as const;
  const made = await askInTurn(
    { env, telling: row, pots: ['translation'] },
    // It is for everyone, so three failures only stop it for today.
    `${name}:${today()}`,
    (ticket, model) =>
      captionsOf(spoken, (lines) => askInLines(ticket, model, howToCaption(lines, lang, names))),
    () => savedSubtitles(env, row.id, lang),
    (answer) => writeJsonOnce(env.MEDIA, row.id, name, { lang, ...timed(telling, lines, answer) }),
    PRICE.translate,
  );
  await removeIfGone(env, row.id);
  return made;
}

/**
 * When 105B joins two lines or splits one, those after it get the wrong number, and nothing in the answer shows where:
 * only the last line is missing. So then it is asked again in two halves, until nothing is missing or a line stands
 * alone.
 */
async function captionsOf(lines: string[], ask: (lines: string[]) => Promise<InTurn>): Promise<InTurn> {
  const said = await ask(lines);
  if (lines.length < 2 || said.every((line) => line !== null)) return said;
  const half = Math.ceil(lines.length / 2);
  const again = await Promise.all(
    [lines.slice(0, half), lines.slice(half)].map((some) =>
      captionsOf(some, ask).catch(() => some.map(() => null)),
    ),
  );
  return again.flat();
}

/** For a telling that everyone may see from now on. What fails is made for the first person who asks for it. */
export async function makeCommonSubtitles(env: Bindings, row: TellingRow): Promise<void> {
  await Promise.all(AT_ONCE.map((lang) => makeSubtitles(env, row, lang).catch(orNull)));
}

/** The sentences of each line, as their words. */
const sentencesOf = ({ words, lines }: Telling): Word[][][] =>
  lines.map(({ from, to }) => {
    const spoken = words.slice(from, to + 1);
    return splitSentences(spoken, MOST_WORDS).map((sentence) => spoken.slice(sentence.from, sentence.to + 1));
  });

/** Not a voice that nobody understood, or a lone "…". */
const hasWords = (text: string) => /\p{L}/u.test(text);

/** Each sentence at the time of the original. One without a translation stays as it was said. */
function timed(telling: Telling, sentences: Word[][][], answer: InTurn): Pick<Subtitles, 'words' | 'lines'> {
  const answers = answer.values();
  const words: Word[] = [];
  const lines = telling.lines.map(({ scene }, i) => {
    const from = words.length;
    for (const sentence of sentences[i] ?? []) {
      const said = hasWords(textOf(sentence)) && answers.next().value;
      const [start, end] = [sentence[0]?.s ?? 0, sentence.at(-1)?.e ?? 0];
      words.push(...(said ? between(spread(withQuotes(said), start, end), start, end) : sentence));
    }
    return { from, to: words.length - 1, scene };
  });
  return { words, lines };
}
