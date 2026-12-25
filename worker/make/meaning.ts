import type { AskWord } from '../../shared/api.ts';
import type { Bindings } from '../env.ts';
import { readForAll, saveForAll } from '../files.ts';
import { hashed } from '../hash.ts';
import { PRICE } from '../paid/index.ts';
import { meaningIn, whatItMeans } from '../prompts.ts';
import { Refused } from '../refused.ts';
import { askInTurn } from './ask.ts';
import { bare, trimmed } from './keywords.ts';
import { type SectionText, sentenceAt } from './section.ts';

/** What one word means in its sentence, in a few words. Saved for everyone who taps the same word there. */
export async function meaningOf(
  env: Bindings,
  section: SectionText,
  { block, sentence, word, lang }: AskWord,
): Promise<string> {
  const text = sentenceAt(section, [block, sentence])?.trim() ?? '';
  const asked = bare(word);
  // Otherwise anyone could have anything explained, with our money.
  if (!asked || !` ${bare(text)} `.includes(` ${asked} `)) throw new Refused('bad');

  const { id } = section.book;
  const name = `word-${lang}-${await hashed(`${text}\n${asked}`)}` as const;
  return askInTurn(
    { env, book: id, pot: 'translation' },
    name,
    whatItMeans(trimmed(word), text, lang),
    () => readForAll(env.MEDIA, id, name),
    (answer) => saveForAll(env.MEDIA, id, name, (answer[meaningIn(lang)] ?? '').replace(/\s+/g, ' ').trim()),
    PRICE.explain,
  );
}
