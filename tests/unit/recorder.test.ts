import { expect, it } from 'vitest';
import { isOver } from '../../web/audio/recorder.ts';

const LIMITS = { talk: 45, inAll: 120 };

it('lets them finish their sentence at the limit, but not a whole new one', () => {
  expect(isOver(44.9, 60, false, LIMITS)).toBe(false);
  expect(isOver(45, 60, true, LIMITS)).toBe(false);
  expect(isOver(46, 61, false, LIMITS)).toBe(true);
  expect(isOver(49, 64, true, LIMITS)).toBe(true);
});

it('never records longer in all than the server takes', () => {
  expect(isOver(10, 119.9, true, LIMITS)).toBe(false);
  expect(isOver(10, 120, true, LIMITS)).toBe(true);
});
