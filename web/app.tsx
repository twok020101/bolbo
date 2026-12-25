import type { ComponentChild } from 'preact';
import { later } from './later.tsx';
import { go, routeNow, useRoute } from './route.ts';
import { Family } from './screens/family.tsx';
import { Invite } from './screens/invite.tsx';
import { Me } from './screens/me.tsx';
import { Read } from './screens/read.tsx';
import { Tell } from './screens/tell.tsx';
import { Unposted } from './screens/unposted.tsx';
import { Watch } from './screens/watch.tsx';
import { hasChosenLang, readingNow, welcomeJudge } from './session.ts';
import './design/base.css';

const Open = later(async () => (await import('./screens/open.tsx')).Open);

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
