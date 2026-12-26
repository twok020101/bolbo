import { Hono } from 'hono';
import { z } from 'zod';
import type { AskWord, WordMeaning } from '../../shared/api.ts';
import { isLanguage } from '../../shared/languages.ts';
import type { App } from '../env.ts';
import { json, known, refuse, toTheEnd } from '../guard.ts';
import { meaningOf } from '../make/meaning.ts';
import { retoldText, sectionText } from '../make/section.ts';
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
  page: z.string().max(3).optional(),
}) satisfies z.ZodType<AskWord>;

books.post('/:id/sections/:n/word', toTheEnd, known, json(Asked), async (c) => {
  const {
    env,
    var: { me },
  } = c;
  const asked = c.req.valid('json');
  const { page } = asked;
  const where = [env, me.id, c.req.param('id'), Number(c.req.param('n'))] as const;
  const retold = page === 'hi' || page === 'en' ? await retoldText(...where, page) : undefined;
  const section = retold ?? (await sectionText(...where));
  if (!section) return refuse(c, 'gone');
  const work = workOn(env, me, section.book.id);
  const isTranslated = !retold && page !== undefined && isLanguage(page) && page !== section.book.lang;
  // They have that page, so it is saved, and costs nothing now. Only what failed then is tried again.
  const shown = isTranslated ? { ...section, ...(await translateSection(work, section, page)) } : section;
  const answer: WordMeaning = { meaning: await meaningOf(work, shown, asked) };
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
