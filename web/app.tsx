import type { ComponentChild } from 'preact';
import { useLetters } from './book/letters.ts';
import { later } from './later.tsx';
import { go, routeNow, useRoute } from './route.ts';
import { Read } from './screens/read.tsx';
import { homeNow, welcomeJudge } from './session.ts';
import './design/base.css';

const Open = later(async () => (await import('./screens/open.tsx')).Open);
const Shelf = later(async () => (await import('./screens/shelf.tsx')).Shelf);
const Tell = later(async () => (await import('./screens/tell.tsx')).Tell);
const Watch = later(async () => (await import('./screens/watch.tsx')).Watch);
const Me = later(async () => (await import('./screens/me.tsx')).Me);
const Unposted = later(async () => (await import('./screens/unposted.tsx')).Unposted);
const Family = later(async () => (await import('./screens/family.tsx')).Family);
const Invite = later(async () => (await import('./screens/invite.tsx')).Invite);

void welcomeJudge();
if (routeNow().at === 'open') {
  const home = homeNow();
  // Behind an open book is the shelf, so that a swipe back from the edge lands there.
  if (home.at === 'read') go({ at: 'books' }, { replace: true });
  go(home, { replace: home.at !== 'read' });
}

export function App() {
  const route = useRoute();
  const { night } = useLetters();
  return (
    <main class="b-app" data-theme={night && route.at === 'read' ? 'night' : undefined}>
      {screen(route)}
    </main>
  );
}

function screen(route: ReturnType<typeof useRoute>): ComponentChild {
  switch (route.at) {
    case 'books':
      return <Shelf />;
    case 'tell':
      return <Tell key={`${route.story}/${route.part}`} story={route.story} part={route.part} />;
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
    default:
      return <Open />;
  }
}
