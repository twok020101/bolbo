/** The teller's own thing: their word on one side of a card, the drawing on the other. */

import type { Thing } from '../../shared/telling.ts';
import { make } from './actor.ts';
import { type Cutout, cutout, type Pixels, shadowOf } from './cutout.ts';
import { ease, still, time } from './motion.ts';

/** The drawing is made smaller than this before it is cut, so a cheap phone does it in one breath. In pixels. */
const LARGEST = 480;
/** The letters of its longest word, without the signs around them. Longer words are written smaller. */
const lengthOf = (said: string) =>
  Math.max(...said.split(/\s+/).map((word) => word.replace(/\p{M}/gu, '').length));

function pixelsOf(img: HTMLImageElement): Pixels {
  const scale = Math.min(1, LARGEST / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('This browser cannot draw');
  pen.drawImage(img, 0, 0, canvas.width, canvas.height);
  return pen.getImageData(0, 0, canvas.width, canvas.height);
}

async function load(address: string): Promise<Pixels> {
  const img = new Image();
  img.src = address;
  await img.decode();
  return pixelsOf(img);
}

/**
 * The drawing of what the teller named, or until there is one, ours of the same thing. Undefined means the word stays: we
 * have none, it could not be fetched, or it would not come off its background.
 */
export async function drawingOf(thing: Thing | undefined): Promise<Cutout | undefined> {
  if (!thing) return;
  try {
    if (thing.state === 'ready' && thing.picture) return cutout(await load(thing.picture));
    const ours = thing.name && (await import('./things.ts')).thingNamed(thing.name);
    if (!ours) return;
    const picture = await load(ours);
    return { picture, shadow: shadowOf(picture) };
  } catch {
    // The word is a good ending too, so nobody needs to hear about it.
    return;
  }
}

function paint({ data, width, height }: Pixels, name: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = name;
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')?.putImageData(new ImageData(data, width, height), 0, 0);
  return canvas;
}

export type Card = {
  el: HTMLElement;
  /** Puts the drawing on the back. */
  draw(drawing: Cutout): void;
  /** Turns the card over to the drawing, if it hasn't been. */
  turn(): void;
  /** Back to the word. */
  close(): void;
};

export function card(said: string): Card {
  const word = make('div', 'b-said', said);
  word.style.setProperty('--letters', `${lengthOf(said)}`);
  const back = make('div', 'b-drawn');
  back.hidden = true;
  return {
    el: make('div', 'b-card-sides', word, back),
    draw({ picture, shadow }) {
      back.replaceChildren(paint(shadow, 'sh'), paint(picture, 'drawing'));
    },
    turn() {
      if (!back.hidden) return;
      back.hidden = false;
      if (still()) {
        back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
        return;
      }
      const edge = 'scale(0,1.06)';
      const turning = 170;
      word.animate([{ transform: 'none' }, { transform: edge }], {
        duration: turning,
        easing: ease.leave,
        fill: 'forwards',
      });
      back.animate(
        [
          { transform: edge, easing: ease.flick },
          { transform: 'scale(1.06,.97)', offset: 0.5, easing: ease.swing },
          { transform: 'none' },
        ],
        { duration: time.enter, delay: turning, fill: 'backwards' },
      );
    },
    close() {
      back.hidden = true;
      for (const animation of word.getAnimations()) animation.cancel();
    },
  };
}
