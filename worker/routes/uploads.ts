import { Hono } from 'hono';
import { chapterOf, sectionOf } from '../../shared/book.ts';
import { isUpload } from '../../shared/upload.ts';
import { myBooks, ownsBook } from '../db/books.ts';
import { removeBooks } from '../delete.ts';
import type { App } from '../env.ts';
import { removeBookFiles } from '../files.ts';
import { json, known, refuse, toTheEnd } from '../guard.ts';
import { makeTellable } from '../make/tellable.ts';
import { workOn } from '../paid/index.ts';
import { bookFor, loadChapter } from '../stories.ts';
import { addChapter, ChapterShape, NewBookShape, startBook } from '../uploads.ts';

/** A person's own books: sending one, chapter by chapter, making a section tellable. Nobody else can open them. */
export const uploads = new Hono<App>();

uploads.get('/', known, async (c) => c.json(await myBooks(c.env.DB, c.var.me.id)));

uploads.post('/', toTheEnd, known, json(NewBookShape), async (c) =>
  c.json(await startBook(c.env, c.var.me.id, c.req.valid('json'))),
);

uploads.put('/:id/chapters/:n', toTheEnd, known, json(ChapterShape), async (c) => {
  await addChapter(c.env, c.var.me.id, c.req.param('id'), Number(c.req.param('n')), c.req.valid('json'));
  return c.body(null, 204);
});

uploads.get('/:id', known, async (c) => {
  const book = await bookFor(c.env, c.var.me.id, c.req.param('id'));
  return book ? c.json(book) : refuse(c, 'gone');
});

uploads.get('/:id/chapters/:n', known, async (c) => {
  const { id, n } = c.req.param();
  const book = await bookFor(c.env, c.var.me.id, id);
  const chapter = book && (await loadChapter(c.env, id, Number(n)));
  return chapter ? c.json(chapter) : refuse(c, 'gone');
});

/** They want to tell this section. Asking again gives what is there. */
uploads.post('/:id/sections/:n', toTheEnd, known, async (c) => {
  const { env } = c;
  const { me } = c.var;
  const [id, n] = [c.req.param('id'), Number(c.req.param('n'))];
  const book = isUpload(id) ? await bookFor(env, me.id, id) : undefined;
  const section = book && sectionOf(book, n);
  const chapter = section && (await loadChapter(env, id, chapterOf(n)));
  if (!chapter) return refuse(c, 'gone');
  const prepared = await makeTellable(workOn(env, me, id), book, section, chapter.blocks);
  // They may have deleted the book in the meantime.
  if (!(await ownsBook(env.DB, me.id, id))) await removeBookFiles(env.MEDIA, id);
  return c.json(prepared);
});

uploads.delete('/:id', toTheEnd, known, async (c) => {
  const id = c.req.param('id');
  if (!(await ownsBook(c.env.DB, c.var.me.id, id))) return refuse(c, 'gone');
  await removeBooks(c.env, [id]);
  return c.body(null, 204);
});
