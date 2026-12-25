import { type ComponentType, render } from 'preact';
import { App, openApp } from './app.tsx';

/** Pages beside the app: two test pages for phones, and the owner's page. */
const tools: Record<string, () => Promise<ComponentType>> = {
  '/lab/sound': async () => (await import('./lab/sound.tsx')).SoundLab,
  '/lab/stage': async () => (await import('./lab/stage.tsx')).StageLab,
  '/admin': async () => (await import('./screens/admin.tsx')).Admin,
};

// Only these are waited for. The app itself comes with this file, so nobody looks at the bare name for longer.
const tool = await tools[location.pathname]?.();
if (!tool) openApp();
const Page = tool ?? App;
const page = document.getElementById('app') as HTMLElement;
// The name that index.html has shown so far.
page.replaceChildren();
render(<Page />, page);
