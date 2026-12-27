import { comparePoints, type Point } from '../../shared/book.ts';
import { breathsOf } from '../../shared/breaths.ts';
import type { Language } from '../../shared/languages.ts';
import { readSound, saveSound } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, paid, priceOfVoice } from '../paid/index.ts';
import { readAloud } from '../paid/sarvam.ts';
import { languageIn } from './language.ts';
import { paragraphsOf, voiceFor, wordsIn } from './narrator.ts';
import type { SectionText } from './section.ts';

/**
 * A book read aloud, one breath at a time: the first words come at once, and only what someone listens to is paid for.
 * Each breath is kept for everyone.
 */

/** Someone waits for it, so not for as long as for a whole voice. In seconds. */
const PATIENCE = 12;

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
  if (!breath) return;
  const text = wordsIn(breath);
  const speaker = voiceFor(work.book, lang, breath.who);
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
