import { render } from 'preact';

const app = document.getElementById('app') as HTMLElement;

if (location.pathname === '/lab/sound') {
  const { SoundLab } = await import('./lab/sound.tsx');
  render(<SoundLab />, app);
} else {
  render(<h1>Bolbo</h1>, app);
}
