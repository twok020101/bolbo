// Cuts the people of a book out of their sheets of poses, puts the pictures where the stage looks for them, and writes in
// people.json how wide they are. It costs nothing. The folder has one sheet for each person, named by their id, such as
// p1.png: on a plain light background three figures, or four of a child, in the order that poses.ts says.
//   node scripts/cut-people.ts <folder> <book>
//
// Then look at <folder>/people.png as scripts/draw-people.ts says.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import type { Pose } from '../shared/story.ts';
import { readPeople, writeReady } from './book-files.ts';
import { canvasOf } from './canvas.ts';
import { LITTLE_BROTHER, posesOf, THREE } from './poses.ts';

const [folder = '', book = ''] = process.argv.slice(2);
if (!folder || !book) throw new Error('Name the folder with the sheets, and the book.');
const people = readPeople(book);
const to = `stories/${book}/pictures`;
mkdirSync(to, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 100 } });
const { open, save } = canvasOf(page);
const rows: string[] = [];
for (const file of readdirSync(folder).filter((name) => /^p\d+\.png$/.test(name))) {
  const id = file.replace('.png', '');
  const person = people.find((one) => one.id === id);
  if (!person) throw new Error(`Nobody in “${book}” is ${id}`);
  try {
    const poses = posesOf(await open(readFileSync(join(folder, file))), THREE, LITTLE_BROTHER);
    const row: string[] = [];
    const wide: Record<Pose, number> = { stand: 0, act: 0, low: 0 };
    for (const { pose, picture, shadow } of poses) {
      wide[pose] = Math.round((100 * picture.width) / picture.height) / 100;
      const drawn = await save(picture);
      writeFileSync(join(to, `${id}-${pose}.webp`), drawn);
      writeFileSync(join(to, `${id}-${pose}.shadow.webp`), await save(shadow));
      row.push(`<img src="data:image/webp;base64,${drawn.toString('base64')}">`);
    }
    person.wide = wide;
    rows.push(`<section><p><b>${id} ${person.latin}</b>: ${person.looks}</p>${row.join('')}</section>`);
  } catch (error) {
    console.log(`  ${id} ${person.latin} FAILED. ${error}`);
    process.exitCode = 1;
  }
}
writeReady(book, people, []);
await page.setContent(`<style>
  body { margin: 0; background: #f2c14e; font: 15px/1.4 sans-serif }
  section { display: grid; grid-template-columns: 240px repeat(3, 1fr); align-items: end; padding: 12px }
  img { height: 300px; max-width: 100%; object-fit: contain; object-position: left bottom }
</style>${rows.join('')}`);
await page.screenshot({ path: join(folder, 'people.png'), fullPage: true });
await browser.close();
console.log(`${rows.length} are done. Look at ${join(folder, 'people.png')}`);
