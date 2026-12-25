import { Hono } from 'hono';
import { z } from 'zod';
import type { AskWord, WordMeaning } from '../../shared/api.ts';
import { isLanguage } from '../../shared/languages.ts';
import type { App } from '../env.ts';
import { json, known, refuse, toTheEnd } from '../guard.ts';
import { meaningOf } from '../make/meaning.ts';
import { sectionText } from '../make/section.ts';
import { translateSection } from '../make/translate.ts';
import { workOn } from '../paid/index.ts';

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
  const {
    env,
    var: { me },
  } = c;
  const section = await sectionText(env, me.id, c.req.param('id'), Number(c.req.param('n')));
  if (!section) return refuse(c, 'gone');
  const work = workOn(env, me, section.book.id);
  const answer: WordMeaning = { meaning: await meaningOf(work, section, c.req.valid('json')) };
  return c.json(answer);
});

books.post('/:id/sections/:n/:lang', toTheEnd, known, async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const lang = c.req.param('lang');
  const section = await sectionText(env, me.id, c.req.param('id'), Number(c.req.param('n')));
  if (!section || !isLanguage(lang) || lang === section.book.lang) return refuse(c, 'gone');
  return c.json(await translateSection(workOn(env, me, section.book.id), section, lang));
});
