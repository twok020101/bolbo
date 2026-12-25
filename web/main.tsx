import { type ComponentType, render } from 'preact';

/** Pages beside the app, loaded only when opened: two test pages for phones, and the owner's page. */
const tools: Record<string, () => Promise<ComponentType>> = {
  '/lab/sound': async () => (await import('./lab/sound.tsx')).SoundLab,
  '/lab/stage': async () => (await import('./lab/stage.tsx')).StageLab,
  '/admin': async () => (await import('./screens/admin.tsx')).Admin,
};

const Page = await tools[location.pathname]?.();
render(Page ? <Page /> : <h1>Bolbo</h1>, document.getElementById('app') as HTMLElement);
