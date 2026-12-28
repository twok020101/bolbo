import { comparePoints, type Point } from '../../shared/book.ts';
import { breathsOf } from '../../shared/breaths.ts';
import type { Language } from '../../shared/languages.ts';
import { readSound, saveSound } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, paid, priceOfVoice } from '../paid/index.ts';
import { readAloud } from '../paid/sarvam.ts';
import { trimmed } from './keywords.ts';
import { languageIn } from './language.ts';
import { paragraphsOf, voiceFor, wordsIn } from './narrator.ts';
import { type SectionText, sentenceAt } from './section.ts';

/**
 * A book read aloud, one breath at a time: the first words come at once, and only what someone listens to is paid for.
 * Each breath is kept for everyone.
 */

/** Someone waits for it, so not for as long as for a whole voice. In seconds. */
const PATIENCE = 12;
/** Longer than any word. A row of them without spaces is no word. */
const WORD_LETTERS = 60;

/** The breath that begins at `point`, as an MP3. Undefined when none begins there. */
export async function sayBreath(
  work: BookWork,
  section: SectionText,
  lang: Language,
  point: Point,
): Promise<ArrayBuffer | undefined> {
  const breath = breathsOf(paragraphsOf(section)).find(
    ({ pieces: [first] }) => first && comparePoints(first.at, point) === 0,
  );
  return breath && say(work, lang, wordsIn(breath), breath.who);
}

/** The word that begins there, by the narrator. Undefined in the middle of a word, or where there is none. */
export async function sayWord(
  work: BookWork,
  section: SectionText,
  lang: Language,
  [block, sentence, letter]: Point,
): Promise<ArrayBuffer | undefined> {
  const text = sentenceAt(section, [block, sentence]) ?? '';
  if (/\S$/.test(text.slice(0, letter))) return;
  const word = trimmed(text.slice(letter).match(/^\S+/)?.[0] ?? '').slice(0, WORD_LETTERS);
  return word ? say(work, lang, word) : undefined;
}

async function say(work: BookWork, lang: Language, text: string, who?: string): Promise<ArrayBuffer> {
  const speaker = voiceFor(work.book, lang, who);
  const language = languageIn(lang, text);
  const { MEDIA } = work.env;
  const name = `aloud-${await hashed([speaker, language, text].join('\n'))}` as const;
  return paid(work, {
    name,
    price: { ...priceOfVoice(text.length), seconds: PATIENCE },
    saved: () => readSound(MEDIA, work.book, name),
    run: async (ticket) => {
      const mp3 = await readAloud(ticket, text, language, { speaker });
      await saveSound(MEDIA, work.book, name, mp3);
      return mp3;
    },
  });
}
