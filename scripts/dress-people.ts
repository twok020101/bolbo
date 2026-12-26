// Gives every plain puppet two more sets of clothes, so that two men of an uploaded book aren't the same man:
// `node scripts/dress-people.ts`. Free. Run it after drawing a plain puppet again.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { SHAPES, type Shape } from '../shared/story.ts';
import type { Pixels } from '../web/stage/cutout.ts';
import { canvasOf } from './canvas.ts';
import { THREE } from './poses.ts';

const FOLDER = 'web/stage/puppets';

/** Hue in degrees, the others from 0 to 1. */
type Colour = { hue: number; full: number; light: number };
/** What it does to a colour. Undefined where it leaves it alone. */
type Dye = (colour: Colour) => Colour | undefined;

const within = (hue: number, from: number, to: number) =>
  from <= to ? hue >= from && hue <= to : hue >= from || hue <= to;
/** Cloth between two hues gets another one, and may become paler or darker. Its folds and stitches stay. */
const dye =
  (from: number, to: number, hue: number, full = 1, light = 1, isCloth = (_: Colour) => true): Dye =>
  (colour) =>
    colour.full > 0.12 && within(colour.hue, from, to) && isCloth(colour)
      ? { hue, full: Math.min(1, colour.full * full), light: Math.min(1, colour.light * light) }
      : undefined;

const isDark = ({ light }: Colour) => light < 0.33;
/** A beak and claws are a stronger yellow than any feather. */
const isFeather = ({ hue, full, light }: Colour) => hue < 36 || full < 0.6 || light > 0.72;

/** The second and the third of each shape in a book. */
const CLOTHES: Record<Shape, [Dye, Dye]> = {
  boy: [dye(52, 110, 208, 1.1), dye(52, 110, 2, 1.1, 1.05)],
  girl: [dye(0, 45, 178, 0.75, 0.85), dye(0, 45, 325, 0.65)],
  man: [dye(330, 8, 212, 1.3), dye(330, 8, 95, 0.9, 1.05)],
  woman: [dye(235, 300, 350, 1.4), dye(235, 300, 165, 1.2, 0.9)],
  old_man: [dye(12, 40, 215, 0.6, 1.15, isDark), dye(12, 40, 110, 0.5, 1.1, isDark)],
  old_woman: [dye(70, 130, 345, 1.6, 1.2), dye(70, 130, 220, 1.6, 1.3)],
  animal: [dye(0, 60, 215, 0.12, 0.95), dye(0, 60, 28, 0.6, 0.55)],
  bird: [dye(0, 60, 205, 0.55, 1, isFeather), dye(0, 60, 225, 0.2, 0.5, isFeather)],
  being: [dye(50, 120, 275, 0.9, 1.1), dye(50, 120, 205, 1, 1.1)],
};

const FURRY: Shape[] = ['animal', 'bird', 'being'];

function toColour(r: number, g: number, b: number): Colour {
  const [most, least] = [Math.max(r, g, b) / 255, Math.min(r, g, b) / 255];
  const light = (most + least) / 2;
  const span = most - least;
  if (span === 0) return { hue: 0, full: 0, light };
  const [red, green, blue] = [r / 255, g / 255, b / 255];
  const sixth =
    most === red
      ? (green - blue) / span
      : most === green
        ? 2 + (blue - red) / span
        : 4 + (red - green) / span;
  return { hue: (sixth * 60 + 360) % 360, full: span / (1 - Math.abs(2 * light - 1)), light };
}

function toPixel({ hue, full, light }: Colour): [number, number, number] {
  const part = (n: number) => {
    const k = (n + hue / 30) % 12;
    return 255 * (light - full * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [part(0), part(8), part(4)];
}

const middle = (numbers: number[]) => numbers.sort((a, b) => a - b)[numbers.length >> 1] ?? 0;

/**
 * Which pixels are skin. The girl's dress has nearly the same orange as her face, but dark lines part the two: what lies
 * between the lines is one patch, and skin is a bit yellower or paler. Some pixels around it count too, as its shade.
 */
function skinOf(colours: Colour[], width: number): Set<number> {
  const [LEAST, AROUND] = [60, 3];
  const skin = new Set<number>();
  const seen = new Set<number>();
  for (const start of colours.keys()) {
    const patch: number[] = [];
    const next = [start];
    for (let at = next.pop(); at !== undefined; at = next.pop()) {
      if (seen.has(at) || (colours[at]?.light ?? 0) <= 0.3) continue;
      seen.add(at);
      patch.push(at);
      next.push(at - 1, at + 1, at - width, at + width);
    }
    const typical = (part: keyof Colour) => middle(patch.map((at) => colours[at]?.[part] ?? 0));
    if (patch.length < LEAST || !within(typical('hue'), 26, 38) || typical('full') < 0.6) continue;
    if (typical('hue') < 31 && typical('light') < 0.54) continue;
    for (const at of patch)
      for (let y = -AROUND; y <= AROUND; y++)
        for (let x = -AROUND; x <= AROUND; x++) skin.add(at + y * width + x);
  }
  return skin;
}

function dressed({ data, width, height }: Pixels, dye: Dye, hasSkin: boolean): Pixels {
  const copy = new Uint8ClampedArray(data);
  const colours = Array.from({ length: width * height }, (_, i) =>
    data[4 * i + 3]
      ? toColour(data[4 * i] ?? 0, data[4 * i + 1] ?? 0, data[4 * i + 2] ?? 0)
      : { hue: 0, full: 0, light: 0 },
  );
  const skin = hasSkin ? skinOf(colours, width) : new Set();
  for (const [i, colour] of colours.entries()) {
    const dyed = skin.has(i) ? undefined : dye(colour);
    if (dyed) copy.set(toPixel(dyed), 4 * i);
  }
  return { data: copy, width, height };
}

const browser = await chromium.launch();
const { open, save } = canvasOf(await browser.newPage());
for (const shape of SHAPES) {
  for (const { pose } of THREE) {
    const picture = await open(readFileSync(`${FOLDER}/${shape}-${pose}.webp`));
    for (const [i, dye] of CLOTHES[shape].entries())
      writeFileSync(
        `${FOLDER}/${shape}_${'bc'[i]}-${pose}.webp`,
        await save(dressed(picture, dye, !FURRY.includes(shape))),
      );
  }
}
await browser.close();
