import { Hono } from 'hono';
import { z } from 'zod';
import type { AskWord, WordMeaning } from '../../shared/api.ts';
import { isLanguage } from '../../shared/languages.ts';
import type { App } from '../env.ts';
import { json, known, refuse, toTheEnd } from '../guard.ts';
import { meaningOf } from '../make/meaning.ts';
import { sectionText } from '../make/section.ts';
import { translateSection } from '../make/translate.ts';

/** What a reader can ask about a book. The phone sends numbers, never text to be translated. */
export const books = new Hono<App>();

const Place = z.int().min(0);
const Asked = z.object({
  block: Place,
  sentence: Place,
  word: z.string().trim().max(60).regex(/^\S+$/),
  lang: z.string().refine(isLanguage),
}) satisfies z.ZodType<AskWord>;

books.post('/:id/sections/:n/word', toTheEnd, known, json(Asked), async (c) => {
  const section = await sectionText(c.req.param('id'), Number(c.req.param('n')));
  if (!section) return refuse(c, 'gone');
  const answer: WordMeaning = { meaning: await meaningOf(c.env, section, c.req.valid('json')) };
  return c.json(answer);
});

books.post('/:id/sections/:n/:lang', toTheEnd, known, async (c) => {
  const lang = c.req.param('lang');
  const section = await sectionText(c.req.param('id'), Number(c.req.param('n')));
  if (!section || !isLanguage(lang) || lang === section.book.lang) return refuse(c, 'gone');
  return c.json(await translateSection(c.env, section, lang));
});
