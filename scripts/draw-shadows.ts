// Makes the shadow of every thing in web/stage/puppets: `node scripts/draw-shadows.ts`. Run it after drawing or
// changing one. The SVG is the only source, and its shadow is made by the same code as a puppet's.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { shadowOf } from '../web/stage/cutout.ts';

const FOLDER = 'web/stage/puppets';

const browser = await chromium.launch();
const page = await browser.newPage();
for (const file of readdirSync(FOLDER).filter((name) => name.endsWith('.svg'))) {
  const drawing = `data:image/svg+xml,${encodeURIComponent(readFileSync(`${FOLDER}/${file}`, 'utf8'))}`;
  // Pixels travel as text, because a long list of numbers takes a second each way.
  const { text, ...size } = await page.evaluate(async (drawing) => {
    const picture = new Image();
    picture.src = drawing;
    await picture.decode();
    const [width, height] = [picture.naturalWidth, picture.naturalHeight];
    const pen = new OffscreenCanvas(width, height).getContext('2d');
    if (!pen) throw new Error('This browser cannot draw');
    pen.drawImage(picture, 0, 0);
    const { data } = pen.getImageData(0, 0, width, height);
    return { text: btoa(data.reduce((text, byte) => text + String.fromCharCode(byte), '')), width, height };
  }, drawing);

  const { data, width, height } = shadowOf({
    ...size,
    data: new Uint8ClampedArray(Buffer.from(text, 'base64')),
  });
  const webp = await page.evaluate(
    async ({ text, width, height }) => {
      const data = Uint8ClampedArray.from(atob(text), (letter) => letter.charCodeAt(0));
      const canvas = document.createElement('canvas');
      // Half as many pixels each way are enough for something so soft.
      canvas.width = Math.round(width / 2);
      canvas.height = Math.round(height / 2);
      const whole = await createImageBitmap(new ImageData(data, width, height));
      canvas.getContext('2d')?.drawImage(whole, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', 0.8).replace(/^.*,/, '');
    },
    { text: Buffer.from(data).toString('base64'), width, height },
  );
  writeFileSync(`${FOLDER}/${file.replace('.svg', '.shadow.webp')}`, Buffer.from(webp, 'base64'));
}
await browser.close();
