import { describe, expect, it } from 'vitest';
import { LITTLE_BROTHER, posesOf, THREE } from '../../scripts/poses.ts';
import type { Pixels } from '../../web/stage/cutout.ts';

type Color = [red: number, green: number, blue: number];
const RED: Color = [190, 30, 40];
const GREEN: Color = [30, 120, 50];
const FLOOR = 180;

/** A made-up figure: a red block, green along its front, which is on the left when it faces left. */
type Block = { from: number; wide: number; tall: number; left?: true; off?: number };

function sheet(blocks: Block[], width = 600, height = 200): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = blocks.find(
        ({ from, wide, tall, off = 0 }) =>
          x >= from && x < from + wide && y >= FLOOR - tall && y < FLOOR - off,
      );
      const isFront = at && (at.left ? x < at.from + 10 : x >= at.from + at.wide - 10);
      // The real model's background is not quite even.
      const ground: Color = [135 + Math.round(x / 60), 210, 235];
      data.set([...(at ? (isFront ? GREEN : RED) : ground), 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const stands = { from: 40, wide: 50, tall: 150 };
const acts = { from: 200, wide: 120, tall: 140 };
const sits = { from: 420, wide: 100, tall: 90 };

const colorAt = ({ data, width, height }: Pixels, x: number, up: number) => [
  ...data.slice(((height - 1 - up) * width + x) * 4, ((height - 1 - up) * width + x) * 4 + 4),
];

describe('a sheet of poses', () => {
  it('is parted into three that are equally high and stand on one floor', () => {
    const poses = posesOf(sheet([stands, acts, sits]), THREE);
    expect(poses.map(({ pose }) => pose)).toEqual(['stand', 'act', 'low']);
    for (const [i, { wide, tall }] of [stands, acts, sits].entries()) {
      const { picture, shadow } = poses[i] ?? {};
      if (!picture || !shadow) throw new Error('A pose is missing');
      expect(picture.height).toBeGreaterThanOrEqual(150);
      expect(picture.height).toBeLessThanOrEqual(152);
      expect(Math.abs(picture.width - wide)).toBeLessThanOrEqual(2);
      expect(colorAt(picture, 20, 3)).toEqual([...RED, 255]);
      expect(colorAt(picture, 20, tall - 5)).toEqual([...RED, 255]);
      if (tall < 145) expect(colorAt(picture, 20, tall + 5)[3]).toBe(0);
      // The shadow has the shape of the whole picture, or it would slip off a figure that sits.
      expect((shadow.width - 36) / (shadow.height - 36)).toBeCloseTo(picture.width / picture.height, 1);
    }
  });

  it('may have one figure reach over the next, and what hangs loose stays with whom it is next to', () => {
    // The arm of the first is above the head of the last, and a bag hangs beside it.
    const arm = { from: 80, wide: 90, tall: 150, off: 130 };
    const bag = { from: 20, wide: 14, tall: 60, off: 30 };
    const low = { from: 110, wide: 80, tall: 90 };
    const far = { from: 300, wide: 60, tall: 140 };
    const poses = posesOf(sheet([{ ...stands, wide: 45 }, arm, bag, low, far]), THREE);
    for (const [i, wide] of [150, 80, 60].entries()) {
      expect(Math.abs((poses[i]?.picture.width ?? 0) - wide)).toBeLessThanOrEqual(2);
    }
    // Nothing of the arm is left above the head.
    const second = poses[1]?.picture;
    expect(second && colorAt(second, 20, 140)[3]).toBe(0);
  });

  it('leaves out the little brother’s third pose, and turns the last to the right', () => {
    const tiptoes = { from: 370, wide: 60, tall: 145 };
    const sad = { from: 480, wide: 60, tall: 148, left: true } as const;
    const poses = posesOf(sheet([stands, acts, tiptoes, sad]), LITTLE_BROTHER);
    expect(poses.map(({ pose }) => pose)).toEqual(['stand', 'act', 'low']);
    for (const { picture } of poses) {
      expect(colorAt(picture, picture.width - 6, 20)).toEqual([...GREEN, 255]);
      expect(colorAt(picture, 6, 20)).toEqual([...RED, 255]);
    }
  });

  it('is refused when figures touch or one is missing, but not for a speck', () => {
    const touching = { ...acts, from: stands.from + stands.wide };
    expect(() => posesOf(sheet([stands, touching, sits]), THREE)).toThrow('2 figures');
    expect(() => posesOf(sheet([stands, acts, sits]), LITTLE_BROTHER)).toThrow('instead of 4');
    expect(posesOf(sheet([stands, acts, sits, { from: 370, wide: 3, tall: 90 }]), THREE)).toHaveLength(3);
  });
});
