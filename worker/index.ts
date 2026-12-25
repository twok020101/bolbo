import { Hono } from 'hono';
import type { App } from './env.ts';

const app = new Hono<App>();

app.get('/api/health', (c) => c.json({ ok: true, ai: c.env.AI }));
app.all('/api/*', (c) => c.json({ error: 'gone' }, 404));

export default { fetch: app.fetch, async scheduled() {} };
