import { Hono } from 'hono';
import { isLanguage } from '../../shared/languages.ts';
import type { App } from '../env.ts';
import { known, refuse } from '../guard.ts';
import { readPhoto } from '../make/photo.ts';

/** Paper books: a photo of one page comes in, and its words go back. */
export const paper = new Hono<App>();

/** How every JPEG starts. */
const JPEG = [0xff, 0xd8, 0xff];

paper.post('/:lang', known, async (c) => {
  const lang = c.req.param('lang');
  const photo = await c.req.arrayBuffer();
  const start = new Uint8Array(photo.slice(0, JPEG.length));
  if (!isLanguage(lang) || !JPEG.every((byte, i) => start[i] === byte)) return refuse(c, 'bad');
  return c.json(await readPhoto(c.env, c.var.me, photo, lang));
});
