import { PHOTO_BYTES } from '../../shared/limits.ts';
import { leanOf } from './level.ts';

/** The longer side of a photo that is sent, in pixels. Small print can still be read. */
const LONGEST = 2200;
/** The same for the small copy that shows how far the page leans. */
const SMALL = 700;

/** A photo as we send it: smaller, with level lines, the right way up, and without the place where it was taken. */
export async function shrink(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { canvas } = drawn(picture, LONGEST, leanIn(picture));
  picture.close();
  for (const quality of [0.85, 0.6]) {
    const photo = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (photo && photo.size <= PHOTO_BYTES) return photo;
  }
  throw new Error('The photo stays too big');
}

function leanIn(picture: ImageBitmap): number {
  const { canvas, pen } = drawn(picture, SMALL, 0);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const grey = Uint8Array.from({ length: data.length / 4 }, (_, i) => {
    const [red = 0, green = 0, blue = 0] = data.subarray(i * 4, i * 4 + 3);
    return (red * 3 + green * 6 + blue) / 10;
  });
  return leanOf(grey, canvas.width, canvas.height);
}

/** The picture turned back by `lean` degrees. Its corners stay in, because a page can fill the whole photo. */
function drawn(picture: ImageBitmap, longest: number, lean: number) {
  const turn = (-lean * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.abs(Math.sin(turn))];
  const width = picture.width * cos + picture.height * sin;
  const height = picture.height * cos + picture.width * sin;
  const scale = Math.min(1, longest / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('No canvas');
  // A picture that can be seen through would turn black.
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.translate(canvas.width / 2, canvas.height / 2);
  pen.rotate(turn);
  pen.scale(scale, scale);
  pen.drawImage(picture, -picture.width / 2, -picture.height / 2);
  return { canvas, pen };
}
