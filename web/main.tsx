import { type ComponentType, render } from 'preact';

/** Pages beside the app: two test pages for phones, and the owner's page. */
const tools: Record<string, () => Promise<ComponentType>> = {
  '/lab/sound': async () => (await import('./lab/sound.tsx')).SoundLab,
  '/lab/stage': async () => (await import('./lab/stage.tsx')).StageLab,
  '/admin': async () => (await import('./screens/admin.tsx')).Admin,
};

const load = tools[location.pathname] ?? (async () => (await import('./app.tsx')).App);
const Page = await load();
render(<Page />, document.getElementById('app') as HTMLElement);
