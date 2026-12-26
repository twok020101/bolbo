import { type ComponentType, render } from 'preact';
import { App, openApp } from './app.tsx';

/** Pages beside the app: two test pages for phones, and the owner's page. */
const tools: Record<string, () => Promise<ComponentType>> = {
  '/lab/sound': async () => (await import('./lab/sound.tsx')).SoundLab,
  '/lab/stage': async () => (await import('./lab/stage.tsx')).StageLab,
  '/admin': async () => (await import('./screens/admin.tsx')).Admin,
};

/** The styles come last in the page, and Safari starts this file without them. Then nothing could be measured. */
const styles = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(
  (link) =>
    link.sheet ??
    new Promise((resolve) => {
      link.addEventListener('load', resolve);
      link.addEventListener('error', resolve);
    }),
);
await Promise.all(styles);

// A file that misses the shelf would otherwise replace the app. screens/bring.tsx takes those that don't.
for (const drag of ['dragover', 'drop'] as const) {
  addEventListener(drag, (event) => event.dataTransfer?.types.includes('Files') && event.preventDefault());
}

// Only these are waited for. The app itself comes with this file, so nobody looks at the bare name for longer.
const tool = await tools[location.pathname]?.();
if (!tool) openApp();
const Page = tool ?? App;
const page = document.getElementById('app') as HTMLElement;
// The name that index.html has shown so far.
page.replaceChildren();
render(<Page />, page);
