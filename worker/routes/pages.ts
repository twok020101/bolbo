import { Hono } from 'hono';
import { publicTelling } from '../db/tellings.ts';
import type { App } from '../env.ts';
import { storyOf } from '../stories.ts';

/** The page behind a shared link. WhatsApp shows its title before anyone opens it, so only public tellings get one. */

async function titleOf(db: D1Database, id: string): Promise<string | null> {
  const told = await publicTelling(db, id);
  const story = told && storyOf(told.story);
  if (!story) return null;
  return `${story.title.hi}, भाग ${told.part}: ${told.name} की आवाज़ में · ${story.title.en}, Part ${told.part}`;
}

export const pages = new Hono<App>();

pages.get('/t/:id', async (c) => {
  const [page, title] = await Promise.all([
    c.env.ASSETS.fetch(new URL('/', c.req.url)),
    titleOf(c.env.DB, c.req.param('id')),
  ]);
  const reply = new Response(page.body, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
  });
  if (!title) return reply;
  // Both calls escape the name.
  return new HTMLRewriter()
    .on('title', { element: (tag) => void tag.setInnerContent(title) })
    .on('meta[property="og:title"]', { element: (tag) => void tag.setAttribute('content', title) })
    .transform(reply);
});
