import type { ComponentChild } from 'preact';
import { useLetters } from './book/letters.ts';
import { useOwnBooks } from './book/library.ts';
import { resumeSending } from './book/sent.ts';
import { useWide } from './design/parts/wide.ts';
import { useGround } from './ground.ts';
import { later } from './later.tsx';
import { go, type Route, routeNow, useRoute } from './route.ts';
import { Open } from './screens/open.tsx';
import { Read } from './screens/read.tsx';
import { Shelf } from './screens/shelf.tsx';
import { homeNow, welcomeJudge } from './session.ts';
import { useTitle } from './title.ts';
import './design/base.css';

// The app opens on one of the three above, so they come with it.
const Tell = later(async () => (await import('./screens/tell.tsx')).Tell);
const Meet = later(async () => (await import('./screens/meet.tsx')).Meet);
const Remember = later(async () => (await import('./screens/remember.tsx')).Remember);
const Paper = later(async () => (await import('./screens/paper.tsx')).Paper);
const Watch = later(async () => (await import('./screens/watch.tsx')).Watch);
const Film = later(async () => (await import('./screens/film.tsx')).Film);
const Me = later(async () => (await import('./screens/me.tsx')).Me);
const Unposted = later(async () => (await import('./screens/unposted.tsx')).Unposted);
const Family = later(async () => (await import('./screens/family.tsx')).Family);
const Invite = later(async () => (await import('./screens/invite.tsx')).Invite);

/** Call once, before the first screen is drawn. */
export function openApp(): void {
  void welcomeJudge();
  void resumeSending();
  if (routeNow().at !== 'open') return;
  const home = homeNow();
  // Behind an open book is the shelf, so that a swipe back from the edge lands there.
  if (home.at === 'read') go({ at: 'books' }, { replace: true });
  go(home, { replace: home.at !== 'read' });
}

export function App() {
  const route = useRoute();
  const { night } = useLetters();
  useOwnBooks(); // their names are on many screens
  useTitle(route);
  const wide = useWide();
  // Only an open book has a night, and only a phone's feed has ink at the top.
  useGround(route.at === 'watch' && !wide ? 'ink' : route.at === 'read' && night ? 'night' : 'sky');
  return <main class="b-app">{screen(route)}</main>;
}

function screen(route: Route): ComponentChild {
  switch (route.at) {
    case 'books':
      return <Shelf />;
    case 'tell':
      return <Tell key={`${route.story}/${route.part}`} story={route.story} part={route.part} />;
    case 'meet':
      return <Meet key={`${route.story}/${route.part}`} story={route.story} part={route.part} />;
    case 'remember':
      return <Remember />;
    case 'paper':
      return <Paper />;
    case 'read':
      return <Read key={`${route.story}/${route.part}`} {...route} />;
    case 'me':
      return route.id ? <Unposted key={route.id} id={route.id} /> : <Me />;
    case 'family':
      return <Family />;
    case 'invite':
      return <Invite key={route.token} token={route.token} />;
    case 'watch':
      return <Watch key={route.id} id={route.id} />;
    case 'film':
      return <Film key={`${route.teller}/${route.story}`} teller={route.teller} story={route.story} />;
    default:
      return <Open />;
  }
}
