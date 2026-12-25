import { describe, expect, it } from 'vitest';
import { cutout, type Pixels } from '../../web/stage/cutout.ts';

type Color = [number, number, number];
const PAPER: Color = [246, 243, 236];
const RED: Color = [190, 30, 40];

/** A made-up drawing: `color` says what is at each place. */
function drawing(width: number, height: number, color: (x: number, y: number) => Color): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data.set([...color(i % width, Math.floor(i / width)), 255], i * 4);
  }
  return { data, width, height };
}

/** A red ball of radius 30 in the middle, with the soft edge that every drawn thing has. */
const ball = (ground: (x: number, y: number) => Color = () => PAPER) =>
  drawing(100, 100, (x, y) => {
    const inside = Math.max(0, Math.min(1, 30.5 - Math.hypot(x - 50, y - 50)));
    const behind = ground(x, y);
    return RED.map((c, i) => c * inside + (behind[i] ?? 0) * (1 - inside)) as Color;
  });

const at = ({ data, width }: Pixels, x: number, y: number) => [
  ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4),
];

describe('cutout', () => {
  it('leaves only the drawing, cropped to its size', () => {
    const cut = cutout(ball());
    expect(cut?.picture.width).toBeGreaterThanOrEqual(60);
    expect(cut?.picture.width).toBeLessThanOrEqual(62);
    if (!cut) return;
    expect(at(cut.picture, 0, 0)[3]).toBe(0);
    expect(at(cut.picture, 30, 30)).toEqual([...RED, 255]);
  });

  it('has a soft edge in the drawing’s own colour', () => {
    const { data = new Uint8ClampedArray() } = cutout(ball())?.picture ?? {};
    const edge = Array.from({ length: data.length / 4 }, (_, i) => [...data.slice(i * 4, i * 4 + 4)]).filter(
      ([, , , alpha = 0]) => alpha > 40 && alpha < 255,
    );
    expect(edge.length).toBeGreaterThan(20);
    for (const [, green = 255] of edge) expect(green).toBeLessThan(140);
  });

  it('keeps light places that the drawing closes in', () => {
    const ring = cutout(
      drawing(100, 100, (x, y) => (Math.abs(Math.hypot(x - 50, y - 50) - 25) < 6 ? RED : PAPER)),
    );
    if (!ring) throw new Error('The ring was lost');
    expect(at(ring.picture, 30, 30)).toEqual([...PAPER, 255]);
  });

  it('makes a shadow that is dark in the middle and gone at the rim', () => {
    const shadow = cutout(ball())?.shadow;
    if (!shadow) throw new Error('No shadow');
    expect([shadow.width, shadow.height]).toEqual([186, 186]);
    expect(at(shadow, 93, 93)).toEqual([74, 23, 4, 127]);
    expect(at(shadow, 0, 0)[3]).toBe(0);
    expect(at(shadow, 93, 18)[3]).toBeGreaterThan(20);
    expect(at(shadow, 93, 18)[3]).toBeLessThan(110);
  });

  it('gives up when the background is not plain, or nothing would be left', () => {
    const busy = (x: number, y: number): Color =>
      ((x >> 3) + (y >> 3)) % 2 ? [20, 60, 160] : [230, 180, 60];
    expect(cutout(ball(busy))).toBeUndefined();
    expect(cutout(drawing(80, 80, () => PAPER))).toBeUndefined();
    expect(cutout(drawing(80, 80, () => RED))).toBeUndefined();
  });
});
