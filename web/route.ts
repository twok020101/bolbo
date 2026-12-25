import { newStore } from './store.ts';

export type Route =
  | { at: 'open' }
  /** `from` is the telling whose teller they want to hear more of. */
  | { at: 'read'; story: string; part: number; from?: string }
  /** Telling, the question and the finished video are steps of one screen: the recording lives only there. */
  | { at: 'tell'; story: string; part: number }
  /** The feed. With an id it opens at that telling, and the rest of the feed is below it. */
  | { at: 'watch'; id?: string }
  | { at: 'me' }
  /** Their own family's videos. */
  | { at: 'family' }
  /** Someone opened a family link. */
  | { at: 'invite'; token: string };

export function toPath(route: Route): string {
  switch (route.at) {
    case 'open':
      return '/';
    case 'read':
    case 'tell':
      return `/${route.at}/${route.story}/${route.part}`;
    case 'watch':
      return route.id ? `/t/${route.id}` : '/watch';
    case 'invite':
      return `/f#${route.token}`;
    default:
      return `/${route.at}`;
  }
}

/** An address that makes no sense opens the start. `hash` is what follows the #, which never reaches the server. */
export function toRoute(path: string, hash: string): Route {
  const [at, first, second] = path.split('/').slice(1);
  if ((at === 'read' || at === 'tell') && first) return { at, story: first, part: Number(second) || 1 };
  if (at === 't' && first) return { at: 'watch', id: first };
  if (at === 'f' && hash) return { at: 'invite', token: hash };
  if (at === 'watch' || at === 'me' || at === 'family') return { at };
  return { at: 'open' };
}

const read = () => toRoute(location.pathname, location.hash.slice(1));
const route = newStore<Route>(read());
addEventListener('popstate', () => route.set(read()));

export const useRoute = route.use;

/** `replace` keeps the back button on the screen before this one. */
export function go(to: Route, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', toPath(to));
  route.set(to);
}
