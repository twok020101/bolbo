import { render } from 'preact';

const app = document.getElementById('app') as HTMLElement;

if (location.pathname === '/lab/stage') {
  const { StageLab } = await import('./lab/stage.tsx');
  render(<StageLab />, app);
} else {
  render(<h1>Bolbo</h1>, app);
}
