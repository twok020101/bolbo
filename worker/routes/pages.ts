import { type Context, Hono } from 'hono';
import { publicTelling } from '../db/tellings.ts';
import type { App } from '../env.ts';
import { storyOf } from '../stories.ts';

/** Every screen is the same page. The browser works out from the address which one to show. */

async function titleOf(db: D1Database, id: string): Promise<string | null> {
  const told = await publicTelling(db, id);
  const story = told && storyOf(told.story);
  if (!story) return null;
  return `${story.title.hi}, भाग ${told.part}: ${told.name} की आवाज़ में · ${story.title.en}, Part ${told.part}`;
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
