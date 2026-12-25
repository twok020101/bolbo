import type { NamedThing } from '../prompts.ts';
import { bare } from './keywords.ts';

/** Decides what may be drawn. The model has the first word on it, and this has the last. */

/** The one thing in the answer, as it was said, and what to draw for it in English. Both '' when there is none. */
export type Named = { said: string; name: string };

export const NOTHING: Named = { said: '', name: '' };

const MOST_WORDS = 4;

/** As whole words. */
const anyOf = (...words: string[]) => new RegExp(`\\b(${words.join('|')})\\b`, 'i');

const PEOPLE = anyOf(
  'm[ae]n|wom[ae]n|boys?|girls?|persons?|people|child(ren)?|kids?|bab(y|ies)|lady|ladies|guys?|crowd|human',
  'mother|father|mom|mum|mummy|dad|papa|parents?|brothers?|sisters?|sons?|daughters?|uncle|aunt(y|ie)?',
  'grand(ma|pa|mother|father|parents?)|husband|wife|friends?|teachers?|neighbours?|neighbors?|famil(y|ies)',
  'actors?|actress(es)?|singers?|players?|cricketers?|footballers?|police(m[ae]n)?|soldiers?|king|queen|face|portrait',
);
const GODS_AND_WEAPONS = anyOf(
  'gods?|goddess(es)?|lord|idols?|deit(y|ies)|prophet|angels?|devil|temples?|mosques?|church(es)?|gurdwara|shrine|cross',
  'krishna|rama?|sita|shiva?|ganesha?|hanuman|durga|lakshmi|saraswati|kali|vishnu|buddha|jesus|christ|allah',
  'bible|quran|koran|gita|rosary',
  'weapons?|guns?|rifles?|pistols?|revolvers?|bullets?|bombs?|grenades?|swords?|daggers?|kni(fe|ves)|spears?|missiles?|axes?',
);

/** For how the teller describes a character. */
export const isDrawable = (description: string): boolean => !GODS_AND_WEAPONS.test(description);

/** Keeps the model's thing only if the teller really said those words and it may be drawn. */
export function allowedThing(answer: string, { said, english, kind }: NamedThing): Named {
  const quote = bare(said);
  const isShort = (text: string) => text !== '' && text.split(/\s+/).length <= MOST_WORDS;
  const wasSaid = ` ${bare(answer)} `.includes(` ${quote} `);
  const isPlain = /^[a-z][a-z -]{1,38}$/i.test(english);
  if (kind !== 'thing' || !wasSaid || !isShort(quote) || !isPlain || !isShort(english)) return NOTHING;
  // In case the model called one of them a thing.
  if (PEOPLE.test(english) || GODS_AND_WEAPONS.test(english)) return NOTHING;
  return { said: said.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, ''), name: english.toLowerCase() };
}
