import { describe, expect, it } from 'vitest';
import { curve, newFlight, toTransform, type Voice } from '../../web/design/parts/flight.ts';

const SKY = 500;
const FRAME = 1 / 60;
const talking: Voice = { said: 0, talking: () => true, level: () => 0.8 };
const quiet: Voice = { said: 0, talking: () => false, level: () => 0 };

type Flight = ReturnType<typeof newFlight>;
const pass = (flight: Flight, secs: number, voice?: Voice) => {
  for (let i = 0; i < secs / FRAME; i++) flight.step(FRAME, voice);
};
/** How far the string bends away from a straight line, in px. */
const bend = (flight: Flight) => {
  const [fromX = 0, , nearX = 0] = (flight.string(flight.place(0, SKY)).match(/-?[\d.]+/g) ?? []).map(Number);
  return fromX * 0.8 - nearX;
};

describe('the kite', () => {
  it('climbs with the time, and stays between the words and the button', () => {
    const flight = newFlight(true);
    const heights = [0, 0.2, 0.4, 0.6, 0.8, 1, 1.5].map((share) => flight.place(share, SKY).y);
    expect(heights).toEqual(heights.toSorted((a, b) => b - a));
    expect(heights.at(-1)).toBe(heights.at(-2)); // full is full
    expect(heights[0]).toBeLessThan(-100);
    expect(heights.at(-1)).toBeGreaterThan(-SKY);
  });

  it('is smaller where there is little room, and never climbs into the words', () => {
    const { y, scale } = newFlight(true).place(1, 160);
    expect(scale).toBe(0.5);
    expect(y).toBe(newFlight(true).place(0, 160).y);
  });

  it('has a tight string while they talk and a slack one while they are quiet', () => {
    const flight = newFlight(false);
    pass(flight, 1, talking);
    const tight = bend(flight);
    pass(flight, 2, quiet);
    expect(tight).toBeLessThan(15);
    expect(bend(flight)).toBeGreaterThan(45);
  });

  it('jumps a little when the voice comes back after a pause', () => {
    const flight = newFlight(true);
    pass(flight, 1, quiet);
    const before = flight.place(0, SKY).y;
    flight.step(FRAME, talking);
    expect(flight.place(0, SKY).y).toBeLessThan(before - 5);
    pass(flight, 2, talking);
    expect(flight.place(0, SKY).y).toBeCloseTo(before, 1);
  });

  it('only climbs, in five steps, when less movement was asked for', () => {
    const flight = newFlight(true);
    pass(flight, 3, talking);
    expect(flight.place(0.39, SKY)).toEqual(newFlight(true).place(0.2, SKY));
  });
});

it('a curve starts and ends where it was told to', () => {
  const [from, to] = [
    { x: 0, y: -400, turn: 0, scale: 1 },
    { x: 120, y: -200, turn: 6, scale: 0.8 },
  ];
  const frames = curve(from, to, { sway: 38, lift: 54, ease: (share) => share });
  expect(frames[0]).toEqual({ transform: toTransform(from) });
  expect(frames.at(-1)).toEqual({ transform: toTransform(to) });
});
