import { newStore } from './store.ts';

export type Route =
  | { at: 'open' }
  /** The shelf. */
  | { at: 'books' }
  /** A section of a book. `from` is the telling that made them want to read on. */
  | { at: 'read'; story: string; part: number; from?: string }
  /** Telling, the question and the finished video are steps of one screen: the recording lives only there. */
  | { at: 'tell'; story: string; part: number }
  /** Talking with someone from the book, after a section. */
  | { at: 'meet'; story: string; part: number }
  /** What they read comes back. */
  | { at: 'remember' }
  /** Photographing the pages of a paper book. */
  | { at: 'paper' }
  /** The feed. With an id it opens at that telling, and the rest of the feed is below it. */
  | { at: 'watch'; id?: string }
  /** The parts of a book that someone told, one after the other. */
  | { at: 'film'; teller: string; story: string }
  /** With an id: a telling of theirs that isn't posted yet. */
  | { at: 'me'; id?: string }
  /** Their own family's videos. */
  | { at: 'family' }
  /** Someone opened a family link. */
  | { at: 'invite'; token: string };

export function toPath(route: Route): string {
  switch (route.at) {
    case 'open':
      return '/';
    case 'read':
      return `/read/${route.story}/${route.part}${route.from ? `?from=${route.from}` : ''}`;
    case 'tell':
      return `/tell/${route.story}/${route.part}`;
    case 'meet':
      return `/meet/${route.story}/${route.part}`;
    case 'watch':
      return route.id ? `/t/${route.id}` : '/watch';
    case 'film':
      return `/film/${route.teller}/${route.story}`;
    case 'me':
      return route.id ? `/me/${route.id}` : '/me';
    case 'invite':
      return `/f#${route.token}`;
    default:
      return `/${route.at}`;
  }
}

/** An address that makes no sense opens the start. What follows a # never reaches the server. */
export function toRoute({ pathname, search, hash }: Pick<URL, 'pathname' | 'search' | 'hash'>): Route {
  const [at, first, second] = pathname.split('/').slice(1);
  const part = Number(second) || 1;
  if (at === 'read' && first) {
    return { at, story: first, part, from: new URLSearchParams(search).get('from') ?? undefined };
  }
  if ((at === 'tell' || at === 'meet') && first) return { at, story: first, part };
  if (at === 't' && first) return { at: 'watch', id: first };
  if (at === 'film' && first && second) return { at, teller: first, story: second };
  if (at === 'f' && hash) return { at: 'invite', token: hash.slice(1) };
  if (at === 'me') return { at, id: first };
  if (at === 'books' || at === 'remember' || at === 'paper' || at === 'watch' || at === 'family')
    return { at };
  return { at: 'open' };
}

const route = newStore<Route>(toRoute(location));
addEventListener('popstate', () => route.set(toRoute(location)));

export const useRoute = route.use;
export const routeNow = route.get;

/** Kept with an address that was opened from another screen of the app. */
const FROM_INSIDE = 'from inside';

/** `replace` keeps the back button on the screen before this one. */
export function go(to: Route, { replace = false } = {}) {
  if (replace) history.replaceState(history.state, '', toPath(to));
  else history.pushState(FROM_INSIDE, '', toPath(to));
  route.set(to);
}

/** Closes a screen: back to where they came from, or to `home` for someone who opened its address directly. */
export function leave(home: Route) {
  if (history.state === FROM_INSIDE) history.back();
  else go(home, { replace: true });
}
