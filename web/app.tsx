import type { ComponentChild } from 'preact';
import { useRoute } from './route.ts';
import './design/base.css';

export function App() {
  const route = useRoute();
  return <main class="b-app">{screen(route)}</main>;
}

function screen(route: ReturnType<typeof useRoute>): ComponentChild {
  switch (route.at) {
    default:
      return <h1>Bolbo</h1>;
  }
}
