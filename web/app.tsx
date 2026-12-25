import type { ComponentChild } from 'preact';
import { later } from './later.tsx';
import { go, routeNow, useRoute } from './route.ts';
import { Read } from './screens/read.tsx';
import { Tell } from './screens/tell.tsx';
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
    default:
      return <Open />;
  }
}
