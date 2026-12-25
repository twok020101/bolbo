import type { ComponentChild } from 'preact';
import { later } from './later.tsx';
import { go, routeNow, useRoute } from './route.ts';
import { Read } from './screens/read.tsx';
import { hasChosenLang, readingNow, welcomeJudge } from './session.ts';
import './design/base.css';

const Open = later(async () => (await import('./screens/open.tsx')).Open);
const Tell = later(async () => (await import('./screens/tell.tsx')).Tell);
const Watch = later(async () => (await import('./screens/watch.tsx')).Watch);
const Me = later(async () => (await import('./screens/me.tsx')).Me);
const Unposted = later(async () => (await import('./screens/unposted.tsx')).Unposted);
const Family = later(async () => (await import('./screens/family.tsx')).Family);
const Invite = later(async () => (await import('./screens/invite.tsx')).Invite);

void welcomeJudge();
// Only a first visit starts with the opening screen. After that, the page they were on is already open.
if (routeNow().at === 'open' && hasChosenLang()) go(readingNow(), { replace: true });

export function App() {
  const route = useRoute();
  return <main class="b-app">{screen(route)}</main>;
}

function screen(route: ReturnType<typeof useRoute>): ComponentChild {
  switch (route.at) {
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
