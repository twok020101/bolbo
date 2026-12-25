import { CONSENT } from '../shared/consent.ts';
import type { Lang } from '../shared/story.ts';
import { api } from './api.ts';
import { newStore } from './store.ts';

/** What this phone remembers about the person using it. */

const LANG = 'bolbo-lang';

const chosen = localStorage.getItem(LANG);
const lang = newStore<Lang>(
  chosen === 'hi' || chosen === 'en' ? chosen : navigator.language.startsWith('en') ? 'en' : 'hi',
);

/** False on the very first visit. Then the opening screen asks. */
export const hasChosenLang = () => localStorage.getItem(LANG) !== null;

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
  await api.join(code);
}
