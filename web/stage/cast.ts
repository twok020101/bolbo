/** A teller's own puppets: cuts every pose of a character out of the one picture they were all drawn in. */

import type { Character } from '../../shared/story.ts';
import type { Cast } from '../../shared/telling.ts';
import { cutout, type Pixels } from './cutout.ts';

/** Addresses of a pose and its shadow, by the name of the story's own picture. */
export type Puppets = Map<string, { picture: string; shadow: string }>;

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('This browser cannot draw');
  return { canvas, pen };
};

function addressOf({ data, width, height }: Pixels): Promise<string> {
  const { canvas, pen } = canvasOf(width, height);
  pen.putImageData(new ImageData(data, width, height), 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('No picture')))),
  );
}

/** A pose that would not come off its background is missing, and the story's own puppet plays it. */
async function cutPoses(sheet: string, { poses }: Character, puppets: Puppets): Promise<void> {
  const img = new Image();
  img.src = sheet;
  await img.decode();
  const { naturalWidth: width, naturalHeight: height } = img;
  const { pen } = canvasOf(width, height);
  pen.drawImage(img, 0, 0);
  for (const [name, [left, top, right, bottom]] of Object.entries(poses)) {
    const [x, y] = [Math.round(left * width), Math.round(top * height)];
    const size = [Math.round(right * width) - x, Math.round(bottom * height) - y] as const;
    const cut = cutout(pen.getImageData(x, y, ...size), true);
    if (!cut) continue;
    const [picture, shadow] = await Promise.all([addressOf(cut.picture), addressOf(cut.shadow)]);
    puppets.set(name, { picture, shadow });
  }
}

export async function puppetsOf(cast: Cast, characters: Character[]): Promise<Puppets> {
  const puppets: Puppets = new Map();
  await Promise.allSettled(
    characters.map((character) => {
      const sheet = cast[character.id];
      return sheet && cutPoses(sheet, character, puppets);
    }),
  );
  return puppets;
}

/** Frees the memory. A feed shows many tellings, each with its own puppets. */
export function forget(puppets: Puppets): void {
  for (const { picture, shadow } of puppets.values()) {
    URL.revokeObjectURL(picture);
    URL.revokeObjectURL(shadow);
  }
}
