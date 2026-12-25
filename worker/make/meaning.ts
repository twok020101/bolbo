import type { AskWord } from '../../shared/api.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, PRICE } from '../paid/index.ts';
import { meaningIn, whatItMeans } from '../prompts.ts';
import { Refused } from '../refused.ts';
import { askInTurn } from './ask.ts';
import { bare, trimmed } from './keywords.ts';
import { type SectionText, sentenceAt } from './section.ts';

/** What one word means in its sentence, in a few words. Saved for everyone who taps the same word there. */
export async function meaningOf(
  work: BookWork,
  section: SectionText,
  { block, sentence, word, lang }: AskWord,
): Promise<string> {
  const text = sentenceAt(section, [block, sentence])?.trim() ?? '';
  const asked = bare(word);
  // Otherwise anyone could have anything explained, with our money.
  if (!asked || !` ${bare(text)} `.includes(` ${asked} `)) throw new Refused('bad');

  const { MEDIA } = work.env;
  const { id } = section.book;
  const name = `word-${lang}-${await hashed(`${text}\n${asked}`)}` as const;
  return askInTurn(
    work,
    name,
    whatItMeans(trimmed(word), text, lang),
    () => readBookFile(MEDIA, id, name),
    (answer) => saveBookFile(MEDIA, id, name, (answer[meaningIn(lang)] ?? '').replace(/\s+/g, ' ').trim()),
    PRICE.explain,
  );
}
