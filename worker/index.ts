import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { cleanUp } from './delete.ts';
import type { App, Bindings } from './env.ts';
import { fromOurPages, limited, logged, refuse, secured, sized, who } from './guard.ts';
import { admin } from './routes/admin.ts';
import { family } from './routes/family.ts';
import { feed } from './routes/feed.ts';
import { make } from './routes/make.ts';
import { me } from './routes/me.ts';
import { media } from './routes/media.ts';
import { pages } from './routes/pages.ts';
import { people } from './routes/people.ts';
import { tellings } from './routes/tellings.ts';

const app = new Hono<App>();

app.use(secured);
app.use('/api/*', logged, fromOurPages, sized, who);
app.on('PUT', ['/api/tellings/:id/pieces/:n', '/api/tellings/:id/voice'], limited('UPLOADS'));
app.use('/api/tellings/:id/:tap{heart|ask|report}', limited('TAPS'));

app.get('/api/health', (c) => c.json({ ok: true, ai: c.env.AI, version: c.env.VERSION.id }));
app.route('/api/me', me);
app.route('/api', make);
app.route('/api/tellings', tellings);
app.route('/api/feed', feed);
app.route('/api/people', people);
app.route('/api/family', family);
app.route('/api/media', media);
app.route('/api/admin', admin);
app.route('/', pages);

app.notFound((c) => refuse(c, 'gone'));
app.onError((error, c) => {
  if (error instanceof HTTPException) return refuse(c, 'bad');
  // Only where it happened: the message may quote what someone said.
  const where = error.stack?.split('\n    at ').slice(1, 4);
  console.error(JSON.stringify({ step: 'error', kind: error.name, where }));
  return refuse(c, 'failed');
});

export default {
  fetch: app.fetch,
  scheduled: (_, env) => cleanUp(env),
} satisfies ExportedHandler<Bindings>;
