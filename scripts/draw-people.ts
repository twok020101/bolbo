// Draws everyone in people-looks.ts, three poses each, and puts the pictures where the stage looks for them. Run it on
// the owner's computer only. It draws 30 sheets for about 27 cents. It stops at 40 cents for all that was ever drawn
// for the same folder:
//   node --env-file=../.env scripts/draw-people.ts <folder>              everyone who has no sheet there yet
//   node --env-file=../.env scripts/draw-people.ts <folder> alice-p1     only these, and again if they have one
//
// Then look at <folder>/people.png, and draw again whoever is wrong. In each row:
// - It is the person described on the left, and not one of the two brothers in other clothes.
// - It is the same person three times, facing right and whole. No blue is left under an arm or along the edge.
// - The first stands, the second does something, the third sits or hangs its head. No red book or table is left.
// - It looks like nobody real, such as an actor who played the part. No religious sign, no weapon, no writing.
// Whoever FAILED because of their figures is not in it: look at their own <name>.png.
// To describe someone better, change people-looks.ts first. Their last sheet stays as <name>.before.png.
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { someoneElse, threePoses } from '../worker/prompts.ts';
import { canvasOf } from './canvas.ts';
import { drawSheet, resultsIn, sheets, spendAtMost, spent } from './looks.ts';
import { EVERYONE, type Look, type Puppet } from './people-looks.ts';
import { LITTLE_BROTHER, posesOf, THREE } from './poses.ts';

/** 30 sheets and 10 of them again are 40 times 0.9 cents. The rest is what is set aside while three are drawn. */
const MOST_DOLLARS = 0.4;
const AT_ONCE = 3;

const [folder = '', ...names] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
const unknown = names.filter((name) => !EVERYONE.some((puppet) => puppet.name === name));
if (unknown.length > 0) {
  const all = EVERYONE.map(({ name }) => name).join(' ');
  throw new Error(`Nobody is called ${unknown.join(' or ')}. There are: ${all}`);
}
const { once } = resultsIn(folder);
spendAtMost(MOST_DOLLARS, folder);
const [elder, boy] = sheets();

const isSmall = (look: Look) => 'body' in look && (look.body === 'child' || look.body === 'creature');

/** One paid call. */
function draw(look: Look): Promise<Buffer> {
  if (!('body' in look)) return drawSheet(undefined, threePoses(look));
  const { who, body, top, legs, feet, hair, face, extra = '', glasses = false, holds } = look;
  const someone = {
    who_in_english: who,
    body,
    top_in_english: top,
    legs_in_english: legs,
    feet_in_english: feet,
    hair_in_english: hair,
    face_in_english: face,
    extra_in_english: extra,
    glasses,
  };
  if (isSmall(look)) return drawSheet(boy, someoneElse(boy, someone));
  return drawSheet(
    elder,
    someoneElse(elder, someone, [
      `Replace the red book of the first figure with: ${holds ?? 'an empty hand that rests on the chest'}.`,
      'Replace the table and the open book of the last figure with: nothing. The last figure still sits on the floor, with both hands on the knees and the head bent down.',
    ]),
  );
}

/** The sheet that is there, or a new one for whoever was named. When that fails, the last one is still theirs. */
async function sheetOf({ name, look }: Puppet): Promise<Buffer> {
  const [sheet, before] = [join(folder, `${name}.png`), join(folder, `${name}.before.png`)];
  const again = names.includes(name) && existsSync(sheet);
  if (again) renameSync(sheet, before);
  return once(`${name}.png`, () => draw(look)).catch((error) => {
    if (again) renameSync(before, sheet);
    throw error;
  });
}

/** Saves someone's pictures, and returns their row in people.png. */
async function make(page: Page, puppet: Puppet): Promise<string> {
  const { name, look, to } = puppet;
  const { open, save } = canvasOf(page);
  const sheet = await sheetOf(puppet);
  const poses = posesOf(await open(sheet), isSmall(look) ? LITTLE_BROTHER : THREE);
  mkdirSync(dirname(to), { recursive: true });
  const row: string[] = [];
  for (const { pose, picture, shadow } of poses) {
    const file = await save(picture);
    writeFileSync(`${to}-${pose}.webp`, file);
    writeFileSync(`${to}-${pose}.shadow.webp`, await save(shadow));
    row.push(`<img src="data:image/webp;base64,${file.toString('base64')}">`);
  }
  const words =
    'body' in look ? [look.who, look.top, look.legs, look.hair, look.extra] : [look.who, look.looks];
  return `<section><p><b>${name}</b>: ${words.filter(Boolean).join(', ')}</p>${row.join('')}</section>`;
}

const wanted = names.length > 0 ? EVERYONE.filter(({ name }) => names.includes(name)) : EVERYONE;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 100 } });
const rows: string[] = [];
for (let i = 0; i < wanted.length; i += AT_ONCE) {
  const some = wanted.slice(i, i + AT_ONCE);
  const made = await Promise.allSettled(some.map((puppet) => make(page, puppet)));
  made.forEach((result, k) => {
    if (result.status === 'fulfilled') rows.push(result.value);
    else console.log(`  ${some[k]?.name} FAILED. ${result.reason}`);
  });
}
await page.setContent(`<style>
  body { margin: 0; background: #f2c14e; font: 15px/1.4 sans-serif }
  section { display: grid; grid-template-columns: 240px repeat(3, 1fr); align-items: end; padding: 12px }
  img { height: 300px; max-width: 100%; object-fit: contain; object-position: left bottom }
</style>${rows.join('')}`);
await page.screenshot({ path: join(folder, 'people.png'), fullPage: true });
await browser.close();
console.log(`${rows.length} of ${wanted.length} are done. ${spent()}. Look at ${join(folder, 'people.png')}`);
if (rows.length < wanted.length) process.exitCode = 1;
