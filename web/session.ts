import { CONSENT } from '../shared/consent.ts';
import { isLanguage, type Language } from '../shared/languages.ts';
import type { Lang } from '../shared/story.ts';
import { api } from './api.ts';
import { keptIn, lastBook } from './book/kept.ts';
import type { Route } from './route.ts';
import { newStore } from './store.ts';

/** What this phone remembers about the person using it. */

const LANG = 'bolbo-lang';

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

const ALSO = 'bolbo-also';

const saved = localStorage.getItem(ALSO) ?? '';
const also = newStore<Language | undefined>(isLanguage(saved) ? saved : undefined);

/** The language, of all that we have, in which they want to read what a word means too. */
export const useAlso = also.use;

export function setAlso(next: Language | undefined) {
  if (next) localStorage.setItem(ALSO, next);
  else localStorage.removeItem(ALSO);
  also.set(next);
}

const AGREED = 'bolbo-consent';

/** They agreed to the words in shared/consent.ts, as those are now. */
export const hasAgreed = () => localStorage.getItem(AGREED) === String(CONSENT);
export const agree = () => localStorage.setItem(AGREED, String(CONSENT));

const AGREED_TO_TALK = 'bolbo-talk-consent';

/** To send what they say to someone in a book. Whoever agreed to send a whole telling has agreed to this too. */
export const hasAgreedToTalk = () => hasAgreed() || localStorage.getItem(AGREED_TO_TALK) === '1';
export const agreeToTalk = () => localStorage.setItem(AGREED_TO_TALK, '1');

const AGREED_TO_READ = 'bolbo-read-consent';

/** To be heard while they read a page aloud. */
export const hasAgreedToRead = () => hasAgreedToTalk() || localStorage.getItem(AGREED_TO_READ) === '1';
export const agreeToRead = () => localStorage.setItem(AGREED_TO_READ, '1');

const AGREED_TO_PHOTOS = 'bolbo-photo-consent';

/** To send photos of pages to be read. */
export const hasAgreedToPhotos = () => localStorage.getItem(AGREED_TO_PHOTOS) === '1';
export const agreeToPhotos = () => localStorage.setItem(AGREED_TO_PHOTOS, '1');

/** Where they are in the book they read last. Undefined before the first one. */
export function readingNow(): Route | undefined {
  const story = lastBook();
  const part = story && keptIn(story).n;
  return part ? { at: 'read', story, part } : undefined;
}

/** Where the app opens: at the page they were on. On the very first visit it asks for a language. */
export const homeNow = (): Route =>
  localStorage.getItem(LANG) ? (readingNow() ?? { at: 'books' }) : { at: 'open' };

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
