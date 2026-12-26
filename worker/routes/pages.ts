import { type Context, Hono } from 'hono';
import { publicTelling } from '../db/tellings.ts';
import type { App, Bindings } from '../env.ts';
import { bookFor } from '../stories.ts';

/** Every screen is the same page. The browser works out from the address which one to show. */

async function titleOf(env: Bindings, id: string): Promise<string | null> {
  const told = await publicTelling(env.DB, id);
  if (!told) return null;
  const voice = `${told.name} की आवाज़ में`;
  if (told.title) return `${told.title}: ${voice}`;
  const book = await bookFor(env, '', told.story);
  if (!book) return null;
  const { title, lang } = book;
  // In a whole book the number says nothing to someone who hasn't opened it.
  const [hi, en] = lang
    ? [title.hi, title.en]
    : [`${title.hi}, भाग ${told.part}`, `${title.en}, Part ${told.part}`];
  return `${hi}: ${voice} · ${en}`;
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
  const [reply, title] = await Promise.all([page(c), titleOf(c.env, c.req.param('id'))]);
  if (!title) return reply;
  // Both calls escape the name.
  return new HTMLRewriter()
    .on('title', { element: (tag) => void tag.setInnerContent(title) })
    .on('meta[property="og:title"]', { element: (tag) => void tag.setAttribute('content', title) })
    .transform(reply);
});

pages.get('*', page);
