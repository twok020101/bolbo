import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page, type Route, test } from '@playwright/test';
import { canvasOf } from '../../scripts/canvas.ts';
import { drawSheet, sheets, spendAtMost } from '../../scripts/looks.ts';
import { LITTLE_BROTHER, posesOf, THREE } from '../../scripts/poses.ts';

const [elder, boy] = sheets();
/** The brothers' real sheets, as if the artist had just sent them. */
const sheetOf = ({ sheet }: { sheet: string }) => readFileSync(`stories/bade-bhai-sahab/${sheet}`);

/** Answers for a picture. While Vite serves the app, a script with its address has the same name. */
const whenShown = (page: Page, name: string, answer: (route: Route) => Promise<void>) =>
  page.route(new RegExp(`/${name}\\.webp`), (route) =>
    route.request().resourceType() === 'image' ? answer(route) : route.continue(),
  );
const webp = (body: Buffer) => (route: Route) => route.fulfill({ body, contentType: 'image/webp' });

for (const [character, figures] of [
  [elder, THREE],
  [boy, LITTLE_BROTHER],
] as const) {
  test(`a sheet drawn over ${character.id} becomes three small pictures that the stage can show`, async ({
    page,
  }) => {
    const { open, save } = canvasOf(page);
    const poses = posesOf(await open(sheetOf(character)), figures);
    expect(poses.map(({ pose }) => pose)).toEqual(['stand', 'act', 'low']);
    expect(new Set(poses.map(({ picture }) => picture.height)).size).toBe(1);

    for (const { picture, shadow } of poses) {
      const [file, dark] = [await save(picture), await save(shadow)];
      expect(file.subarray(8, 12).toString()).toBe('WEBP');
      expect(file.length).toBeLessThan(70_000);
      expect(dark.length).toBeLessThan(10_000);

      // In the place of a puppet that is on the stage already.
      await whenShown(page, 'boy-run', webp(file));
      await whenShown(page, 'boy-run.shadow', webp(dark));
      await page.goto('/lab/stage?film=1/field');
      await expect(page.locator('.video[data-ready]')).toBeVisible();
      const puppet = page.locator('.b-actor', { has: page.locator('img[src*="/boy-run.webp"]') });
      await expect(puppet).toBeVisible();
      const ratio = await puppet.evaluate((el: HTMLElement) => el.offsetWidth / el.offsetHeight);
      expect(ratio).toBeCloseTo(picture.width / picture.height, 1);
      await page.unrouteAll();
    }
  });
}

test('a puppet whose picture is late does not leave its rod on the stage', async ({ page }) => {
  let arrive = () => {};
  const late = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  await whenShown(page, 'boy-run', async (route) => {
    await late;
    await route.continue();
  });
  await page.goto('/lab/stage?film=1/field');
  const rod = page.locator('.b-actor .rod').first();
  await expect(rod).toBeAttached();
  await expect(rod).toBeHidden();
  arrive();
  await expect(rod).toBeVisible();
});

test('drawing stops before it could cost more than allowed, also when the script is started again', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'bolbo-'));
  const dollars = () => Number(readFileSync(join(folder, 'dollars.txt'), 'utf8'));
  const { fetch } = globalThis;
  let calls = 0;
  let reply = () => Response.json({ data: [{ b64_json: 'aGk=' }], usage: { cost: 0.009 } });
  process.env.OPENROUTER_API_KEY = 'made-up';
  globalThis.fetch = async () => {
    calls++;
    return reply();
  };
  try {
    spendAtMost(0.05, folder);
    await drawSheet(boy, 'A made-up order');
    await drawSheet(undefined, 'From words alone');
    expect(dollars()).toBeCloseTo(0.018);
    // Three at once: what each could cost is set aside first, so there is room for only one.
    const three = [1, 2, 3].map(() => drawSheet(elder, 'A made-up order'));
    const ends = await Promise.allSettled(three);
    expect(ends.map(({ status }) => status)).toEqual(['fulfilled', 'rejected', 'rejected']);
    expect(calls).toBe(3);

    spendAtMost(0.05, folder);
    reply = () => new Response('No', { status: 500 });
    await expect(drawSheet(boy, 'Refused, and free')).rejects.toThrow('500');
    expect(dollars()).toBeCloseTo(0.027);
    spendAtMost(0.04, folder);
    await expect(drawSheet(boy, 'Too much')).rejects.toThrow('is the most');
    expect(calls).toBe(4);
  } finally {
    globalThis.fetch = fetch;
    delete process.env.OPENROUTER_API_KEY;
  }
});
