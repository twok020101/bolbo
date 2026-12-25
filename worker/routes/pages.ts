import { type Context, Hono } from 'hono';
import { publicTelling } from '../db/tellings.ts';
import type { App } from '../env.ts';
import { bookOf } from '../stories.ts';

/** Every screen is the same page. The browser works out from the address which one to show. */

async function titleOf(db: D1Database, id: string): Promise<string | null> {
  const told = await publicTelling(db, id);
  const book = told && bookOf(told.story);
  if (!book) return null;
  const { title, lang } = book;
  // In a whole book the number says nothing to someone who hasn't opened it.
  const [hi, en] = lang ? [title.hi, title.en] : [`${title.hi}, भाग ${told.part}`, `${title.en}, Part ${told.part}`];
  return `${hi}: ${told.name} की आवाज़ में · ${en}`;
}

async function page(c: Context<App>): Promise<Response> {
  const { body } = await c.env.ASSETS.fetch(new URL('/', c.req.url));
  return new Response(body, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
  });
}

export const pages = new Hono<App>();

/** A shared link. WhatsApp shows its title before anyone opens it, so only public tellings get one. */
pages.get('/t/:id', async (c) => {
  const [reply, title] = await Promise.all([page(c), titleOf(c.env.DB, c.req.param('id'))]);
  if (!title) return reply;
  // Both calls escape the name.
  return new HTMLRewriter()
    .on('title', { element: (tag) => void tag.setInnerContent(title) })
    .on('meta[property="og:title"]', { element: (tag) => void tag.setAttribute('content', title) })
    .transform(reply);
});

pages.get('*', page);
