// Opens and saves pictures with a browser's canvas, so that scripts need no library for it.
import type { Page } from '@playwright/test';
import type { Pixels } from '../web/stage/cutout.ts';

export function canvasOf(page: Page) {
  /** Of a png or a jpeg. */
  const open = (file: Buffer): Promise<Pixels> =>
    page.evaluate(async (bytes) => {
      const picture = await createImageBitmap(new Blob([bytes]));
      const { width, height } = picture;
      const pen = new OffscreenCanvas(width, height).getContext('2d');
      if (!pen) throw new Error('This browser cannot draw');
      pen.drawImage(picture, 0, 0);
      return { data: pen.getImageData(0, 0, width, height).data, width, height };
    }, new Uint8Array(file));

  /** As a webp. */
  const save = async (pixels: Pixels): Promise<Buffer> =>
    Buffer.from(
      await page.evaluate(async ({ data, width, height }) => {
        const canvas = new OffscreenCanvas(width, height);
        canvas.getContext('2d')?.putImageData(new ImageData(data, width, height), 0, 0);
        const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 });
        return new Uint8Array(await blob.arrayBuffer());
      }, pixels),
    );

  return { open, save };
}
