import { CONSENT } from '../shared/consent.ts';
import type { Lang } from '../shared/story.ts';
import { api } from './api.ts';
import type { Place } from './place.ts';
import type { Route } from './route.ts';
import { newStore } from './store.ts';

/** What this phone remembers about the person using it. */

const LANG = 'bolbo-lang';
const READING = 'bolbo-reading';

const chosen = localStorage.getItem(LANG);
const lang = newStore<Lang>(
  chosen === 'hi' || chosen === 'en' ? chosen : navigator.language.startsWith('en') ? 'en' : 'hi',
);
document.documentElement.lang = lang.get();

export const useLang = lang.use;

export function setLang(next: Lang) {
  localStorage.setItem(LANG, next);
  document.documentElement.lang = next;
  lang.set(next);
}

const AGREED = 'bolbo-consent';

/** They agreed to the words in shared/consent.ts, as those are now. */
export const hasAgreed = () => localStorage.getItem(AGREED) === String(CONSENT);
export const agree = () => localStorage.setItem(AGREED, String(CONSENT));

/** The part of a story that someone read last, and how far they got. */
type Reading = { story: string; part: number; place?: Place };

const saved = localStorage.getItem(READING);
const reading = newStore<Reading>(saved ? JSON.parse(saved) : { story: 'bade-bhai-sahab', part: 1 });

const toRead = ({ story, part }: Reading): Route => ({ at: 'read', story, part });

/** Where "Read" leads. */
export const useReading = (): Route => toRead(reading.use());
export const readingNow = (): Route => toRead(reading.get());

/** Where the app opens: at the page they were on. On the very first visit it asks for a language. */
export const homeNow = (): Route => (localStorage.getItem(LANG) ? readingNow() : { at: 'open' });

export function keepReading(now: Reading) {
  localStorage.setItem(READING, JSON.stringify(now));
  reading.set(now);
}

/** Where they left this part. Undefined if they finished it, or have opened another one since. */
export function placeKept(story: string, part: number): Place | undefined {
  const last = reading.get();
  return last.story === story && last.part === part ? last.place : undefined;
}

const HEARTS = 'bolbo-hearts';

/** How many of a telling's hearts its teller hasn't seen on this phone yet. */
export function newHearts(id: string, hearts: number): number {
  const [seenOn, seen] = localStorage.getItem(HEARTS)?.split(' ') ?? [];
  return Math.max(0, hearts - (seenOn === id ? Number(seen) : 0));
}
export const sawHearts = (id: string, hearts: number) => localStorage.setItem(HEARTS, `${id} ${hearts}`);

/** Judges get a link that ends in #judge=…, so that their tellings have their own money. */
export async function welcomeJudge() {
  const code = new URLSearchParams(location.hash.slice(1)).get('judge');
  if (!code) return;
  history.replaceState(null, '', location.pathname);
  // Without it their tellings use everyone's money, which works just the same.
  await api.join(code).catch(() => undefined);
}
