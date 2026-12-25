import type { ComponentChild } from 'preact';
import { useRoute } from './route.ts';
import { Tell } from './screens/tell.tsx';
import './design/base.css';

export function App() {
  const route = useRoute();
  return <main class="b-app">{screen(route)}</main>;
}

function screen(route: ReturnType<typeof useRoute>): ComponentChild {
  switch (route.at) {
    case 'tell':
      return <Tell key={`${route.story}/${route.part}`} story={route.story} part={route.part} />;
    default:
      return <h1>Bolbo</h1>;
  }
}
