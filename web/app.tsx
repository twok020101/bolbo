import type { ComponentChild } from 'preact';
import { useRoute } from './route.ts';
import { Watch } from './screens/watch.tsx';
import './design/base.css';

export function App() {
  const route = useRoute();
  return <main class="b-app">{screen(route)}</main>;
}

function screen(route: ReturnType<typeof useRoute>): ComponentChild {
  switch (route.at) {
    case 'watch':
      return <Watch key={route.id} id={route.id} />;
    default:
      return <h1>Bolbo</h1>;
  }
}
