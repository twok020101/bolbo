import { type Context, Hono } from 'hono';
import type { Book } from '../../shared/book.ts';
import { isUpload } from '../../shared/upload.ts';
import { publicTelling } from '../db/tellings.ts';
import type { App, Bindings } from '../env.ts';
import { filmBy } from '../films.ts';
import { bookFor } from '../stories.ts';

/** Every screen is the same page. The browser works out from the address which one to show. */

type Shown = { title: string; picture?: string | undefined };

/** The most chapters of a story whose parts each have a picture. */
const SHORT = 3;

/** From scripts/draw-links.ts. Every part of a short story has its own, and a book with many chapters has one. */
function pictureOf({ id, chapters, sections }: Book, n: number): string | undefined {
  const told = isUpload(id) ? [] : sections.filter(({ tellable }) => tellable);
  const isLong = chapters.length > SHORT;
  const part = (!isLong && told.find((section) => section.n === n)) || told[0];
  return part && `/links/${id}-${part.n}.jpg`;
}

async function telling(env: Bindings, id: string): Promise<Shown | undefined> {
  const told = await publicTelling(env.DB, id);
  if (!told) return;
  const voice = `${told.name} की आवाज़ में`;
  if (told.title) return { title: `${told.title}: ${voice}` };
  const book = await bookFor(env, '', told.story);
  if (!book) return;
  const { title, lang } = book;
  // In a whole book the number says nothing to someone who hasn't opened it.
  const [hi, en] = lang
    ? [title.hi, title.en]
    : [`${title.hi}, भाग ${told.part}`, `${title.en}, Part ${told.part}`];
  return { title: `${hi}: ${voice} · ${en}`, picture: pictureOf(book, told.part) };
}

async function film(env: Bindings, person: string, story: string): Promise<Shown | undefined> {
  const [first] = await filmBy(env, person, story);
  const [told, book] = await Promise.all([
    first ? publicTelling(env.DB, first) : null,
    bookFor(env, '', story),
  ]);
  if (!told || !book) return;
  const { title } = book;
  return {
    title: `${title.hi}, पूरी फ़िल्म: ${told.name} की आवाज़ में · ${title.en}, the film`,
    picture: pictureOf(book, told.part),
  };
}

/** Only a book on the shelf: nobody else learns what someone has uploaded. */
async function open(env: Bindings, id: string, n: number): Promise<Shown | undefined> {
  const book = isUpload(id) ? undefined : await bookFor(env, '', id);
  if (!book) return;
  return { title: `${book.title.hi} · ${book.title.en}`, picture: pictureOf(book, n) };
}

async function page(c: Context<App>): Promise<Response> {
  const { body } = await c.env.ASSETS.fetch(new URL('/', c.req.url));
  return new Response(body, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
  });
}

/** The page, with what WhatsApp shows for its link before anyone opens it. */
async function shown(c: Context<App>, about: Promise<Shown | undefined>): Promise<Response> {
  const [reply, found] = await Promise.all([page(c), about]);
  if (!found) return reply;
  const { title, picture } = found;
  // Both calls escape the name.
  const rewriter = new HTMLRewriter()
    .on('title', { element: (tag) => void tag.setInnerContent(title) })
    .on('meta[property="og:title"]', { element: (tag) => void tag.setAttribute('content', title) });
  if (picture) {
    const address = new URL(picture, c.req.url).href;
    rewriter.on('meta[property="og:image"]', {
      element: (tag) => void tag.setAttribute('content', address),
    });
  }
  return rewriter.transform(reply);
}

export const pages = new Hono<App>();

/** Only public tellings say what they are. A search engine keeps none of them. */
async function video(c: Context<App>, about: Promise<Shown | undefined>): Promise<Response> {
  const reply = await shown(c, about);
  reply.headers.set('x-robots-tag', 'noindex');
  return reply;
}
pages.get('/t/:id', (c) => video(c, telling(c.env, c.req.param('id'))));
pages.get('/film/:teller/:story', (c) => video(c, film(c.env, c.req.param('teller'), c.req.param('story'))));

pages.get('/read/:id/:n', (c) => shown(c, open(c.env, c.req.param('id'), Number(c.req.param('n')))));

pages.get('*', page);
