import { expect, it, vi } from 'vitest';
import type { Route } from '../../web/route.ts';

// The module reads the address bar when it loads, and there is none here.
vi.stubGlobal('location', new URL('https://bolbo.test/'));
vi.stubGlobal('addEventListener', () => {});
const { toPath, toRoute } = await import('../../web/route.ts');

const open = (address: string) => toRoute(new URL(address, 'https://bolbo.test'));

it.each<Route>([
  { at: 'open' },
  { at: 'read', story: 'kabuliwala', part: 2 },
  { at: 'read', story: 'kabuliwala', part: 2, from: '7e1c' },
  { at: 'tell', story: 'kabuliwala', part: 1 },
  { at: 'meet', story: 'alice', part: 101 },
  { at: 'watch' },
  { at: 'watch', id: '7e1c' },
  { at: 'film', teller: '7e1c', story: 'kabuliwala' },
  { at: 'me' },
  { at: 'family' },
  { at: 'invite', token: 'secret' },
])('opens the same screen again from its address: $at', (route) => {
  expect(open(toPath(route))).toEqual(route);
});

it('reads from the first part when the address names none', () => {
  expect(open('/read/kabuliwala')).toEqual({ at: 'read', story: 'kabuliwala', part: 1 });
});

it.each(['/read', '/t', '/f', '/film', '/film/7e1c', '/nowhere'])('opens the start for %s', (address) => {
  expect(open(address)).toEqual({ at: 'open' });
});

it('keeps a family link away from the server', () => {
  expect(new URL(toPath({ at: 'invite', token: 'secret' }), 'https://bolbo.test').pathname).toBe('/f');
});
