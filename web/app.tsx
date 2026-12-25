import type { ComponentChild } from 'preact';
import { useRoute } from './route.ts';
import { Family } from './screens/family.tsx';
import { Invite } from './screens/invite.tsx';
import { Me } from './screens/me.tsx';
import { Unposted } from './screens/unposted.tsx';
import './design/base.css';

export function App() {
  const route = useRoute();
  return <main class="b-app">{screen(route)}</main>;
}

function screen(route: ReturnType<typeof useRoute>): ComponentChild {
  switch (route.at) {
    case 'me':
      return route.id ? <Unposted key={route.id} id={route.id} /> : <Me />;
    case 'family':
      return <Family />;
    case 'invite':
      return <Invite key={route.token} token={route.token} />;
    default:
      return <h1>Bolbo</h1>;
  }
}
