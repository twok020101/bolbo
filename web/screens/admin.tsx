import { useCallback, useEffect, useState } from 'preact/hooks';
import type { AdminPage, BookDecision, Decision, PotSize, PotState, Spending } from '../../shared/admin.ts';
import { ApiError, api, send } from '../api.ts';

/** The owner's page, at /admin: judge books and posts, set the limits, stop all spending. Plain on purpose. */

/** Forgotten when the tab closes. */
const SAVED = 'bolbo-admin-key';

type Post = AdminPage['posts'][number];
type UploadedBook = AdminPage['books'][number];
/** Undefined when it failed. The page has said so by then. */
type Ask = (
  method: string,
  path: string,
  json?: Decision | BookDecision | PotSize | Spending,
) => Promise<Response | undefined>;
type Change = (...asked: Parameters<Ask>) => Promise<void>;

const REVIEWS = {
  held: 'Hidden, waiting for you',
  passed: 'Showing, checked by Sarvam',
  approved: 'Showing, approved by you',
  removed: 'Hidden',
};

const STATES = {
  waiting: 'Waiting for you. Until then only the family sees its videos',
  approved: 'Approved. Everyone can see its videos',
  refused: 'Refused. Only the family sees its videos',
};

export function Admin() {
  const [key, setKey] = useState(() => sessionStorage.getItem(SAVED) ?? '');
  const [page, setPage] = useState<AdminPage>();
  const [problem, setProblem] = useState('');

  const ask: Ask = useCallback(
    async (method, path, json) => {
      setProblem('');
      try {
        return await send(method, `/admin${path}`, { adminKey: key, json });
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        setProblem(error.why === 'gone' ? 'Not found. Is the key right?' : `Not done: ${error.why}`);
      }
    },
    [key],
  );
  const load = useCallback(async () => {
    const reply = await ask('GET', '');
    if (!reply) return;
    sessionStorage.setItem(SAVED, key);
    setPage(await reply.json());
  }, [ask, key]);
  const change: Change = async (...asked) => {
    if (await ask(...asked)) await load();
  };

  useEffect(() => {
    if (key) load();
  }, [key, load]);

  return (
    <main style={{ padding: 'var(--space-4)' }}>
      <h1>Bolbo admin</h1>
      <p role="alert">{problem}</p>
      {page ? (
        <Everything page={page} ask={ask} change={change} />
      ) : (
        // The same key again: the first time, perhaps only the connection failed.
        <AskForKey onKey={(typed) => (typed === key ? load() : setKey(typed))} />
      )}
    </main>
  );
}

function AskForKey({ onKey }: { onKey: (key: string) => void }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onKey(String(new FormData(event.currentTarget).get('key')).trim());
      }}
    >
      <label>
        Key <input name="key" type="password" autocomplete="off" required />
      </label>{' '}
      <button type="submit">Open</button>
    </form>
  );
}

function Everything({ page, ask, change }: { page: AdminPage; ask: Ask; change: Change }) {
  const spending = page.pots.some((pot) => pot.enabled);
  const useTestingPot = async () => {
    await api.join();
    await change('PUT', '/testing');
  };
  return (
    <>
      <h2>Today</h2>
      <ul>
        {Object.entries(page.today).map(([what, count]) => (
          <li key={what}>
            {what}: {count}
          </li>
        ))}
      </ul>
      <h2>Money</h2>
      <button type="button" onClick={() => change('PUT', '/spending', { allowed: !spending })}>
        {spending ? 'Stop all paid calls' : 'Allow paid calls again'}
      </button>{' '}
      <button type="button" onClick={useTestingPot}>
        Use the testing pot in this browser
      </button>
      {page.pots.map((pot) => (
        <Pot key={pot.id} pot={pot} change={change} />
      ))}
      <h2>Uploaded books</h2>
      {page.books.map((book) => (
        <BookRow key={book.id} book={book} change={change} />
      ))}
      <h2>Posts</h2>
      {page.posts.map((post) => (
        <PostRow key={post.id} post={post} ask={ask} change={change} />
      ))}
    </>
  );
}

/** Pots are kept in paise and cents, and shown in rupees and dollars. */
function Pot({ pot, change }: { pot: PotState; change: Change }) {
  const unit = pot.id.startsWith('draw:') ? '$' : 'Rs';
  const cap = (words: string, used: number, name: keyof PotSize) => (
    <label>
      {words} {unit} {(used / 100).toFixed(2)} of{' '}
      <input name={name} type="number" min="0" step="0.01" required defaultValue={String(pot[name] / 100)} />
    </label>
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const typed = new FormData(event.currentTarget);
        const amount = (name: keyof PotSize) => Math.round(Number(typed.get(name)) * 100);
        change('PATCH', `/pots/${pot.id}`, { dayCap: amount('dayCap'), totalCap: amount('totalCap') });
      }}
    >
      <h3>
        {pot.id} {pot.enabled ? '' : '(stopped)'}
      </h3>
      {cap('Today', pot.dayUsed, 'dayCap')} {cap('In all', pot.totalUsed, 'totalCap')}{' '}
      <button type="submit">Save</button>
    </form>
  );
}

function BookRow({ book, change }: { book: UploadedBook; change: Change }) {
  const { id, title, author, lang, words, state, videos, name, at, start } = book;
  const decide = (label: string, to: BookDecision['state']) =>
    state !== to && (
      <button type="button" onClick={() => change('PUT', `/books/${id}`, { state: to })}>
        {label}
      </button>
    );
  return (
    <article>
      <h3>
        {title}, {author || 'no author'}
      </h3>
      <p>
        {STATES[state]}. Videos that wait: {videos}. {words.toLocaleString()} words, {lang}. From{' '}
        {name || 'someone without a name'}, {new Date(at).toLocaleString()}
      </p>
      <p lang={lang} style={{ whiteSpace: 'pre-line' }}>
        {start}…
      </p>
      {decide('Approve', 'approved')} {decide('Refuse', 'refused')}
    </article>
  );
}

function PostRow({ post, ask, change }: { post: Post; ask: Ask; change: Change }) {
  const [voice, setVoice] = useState('');
  useEffect(() => () => URL.revokeObjectURL(voice), [voice]);
  // An <audio> can't send the key, so the page fetches the voice itself.
  const listen = async () => {
    const reply = await ask('GET', `/tellings/${post.id}/voice`);
    if (reply) setVoice(URL.createObjectURL(await reply.blob()));
  };
  const decide = (words: string, review: Decision['review']) =>
    post.review !== review && (
      <button type="button" onClick={() => change('PUT', `/tellings/${post.id}`, { review })}>
        {words}
      </button>
    );
  return (
    <article>
      <h3>
        {post.name}, {post.story} {post.part}
      </h3>
      <p>
        {REVIEWS[post.review]}. {post.audience === 'family' && 'Shared with family only. '}
        Reports: {post.reports}. {new Date(post.at).toLocaleString()}
      </p>
      <p lang="hi">{post.words}</p>
      {/* biome-ignore lint/a11y/useMediaCaption: the words are right above it. */}
      {voice && <audio controls autoplay src={voice} />}
      <button type="button" onClick={listen}>
        Listen
      </button>{' '}
      {decide('Approve', 'approved')} {decide('Hide', 'removed')}
    </article>
  );
}
