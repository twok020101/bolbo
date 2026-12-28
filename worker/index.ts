import { Hono } from 'hono';
import { cleanUp } from './delete.ts';
import type { App, Bindings } from './env.ts';
import { explain, fromOurPages, limited, logged, refuse, secured, sized, who } from './guard.ts';
import { admin } from './routes/admin.ts';
import { books } from './routes/books.ts';
import { family } from './routes/family.ts';
import { feed } from './routes/feed.ts';
import { make } from './routes/make.ts';
import { me } from './routes/me.ts';
import { media } from './routes/media.ts';
import { meet } from './routes/meet.ts';
import { pages } from './routes/pages.ts';
import { paper } from './routes/paper.ts';
import { people } from './routes/people.ts';
import { tellings } from './routes/tellings.ts';
import { uploads } from './routes/uploads.ts';

const app = new Hono<App>();

app.use(secured);
app.use('/api/*', logged, fromOurPages, sized, who);
app.on('PUT', ['/api/tellings/:id/pieces/:n', '/api/tellings/:id/voice'], limited('UPLOADS'));
app.use('/api/paper/*', limited('UPLOADS'));
app.use('/api/tellings/:id/:tap{heart|ask|report}', limited('TAPS'));
// Every reel that leaves a screen sends one, and a whole room may be watching on the same Wi-Fi.
app.on('PUT', '/api/tellings/:id/watched', limited('WATCHED'));
app.on('POST', '/api/books/:id/sections/:n', limited('TRANSLATIONS'));
app.on('POST', '/api/books/:id/sections/:n/:what', (c, next) => {
  const what = c.req.param('what');
  return limited(what === 'aloud' ? 'LISTENING' : what === 'ask' ? 'TALKS' : 'TRANSLATIONS')(c, next);
});
app.on('PUT', '/api/books/:id/sections/:n/hear', limited('TALKS'));
app.get('/api/books/:id/sections/:n/follow/:lang', limited('TALKS'));
app.on('POST', '/api/tellings/:id/:what{subtitles|voices}/:lang', limited('TRANSLATIONS'));
app.use('/api/meet/*', limited('TALKS'));
app.on('POST', '/api/books', limited('NEW_BOOKS'));
app.on('PUT', '/api/books/:id/chapters/:n', limited('CHAPTERS'));

app.get('/api/health', (c) => c.json({ ok: true, ai: c.env.AI, version: c.env.VERSION.id }));
app.route('/api/me', me);
app.route('/api', make);
app.route('/api/tellings', tellings);
app.route('/api/books', uploads);
app.route('/api/books', books);
app.route('/api/meet', meet);
app.route('/api/paper', paper);
app.route('/api/feed', feed);
app.route('/api/people', people);
app.route('/api/family', family);
app.route('/api/media', media);
app.route('/api/admin', admin);
// A file of an older version must not turn into the page: phones keep what is in /assets for a year.
app.all('/:folder{api|assets}/*', (c) => refuse(c, 'gone'));
app.route('/', pages);

app.notFound((c) => refuse(c, 'gone'));
app.onError(explain);

export default {
  fetch: app.fetch,
  scheduled: (_, env) => cleanUp(env),
} satisfies ExportedHandler<Bindings>;
