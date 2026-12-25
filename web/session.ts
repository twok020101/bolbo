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

/** Judges get a link that ends in #judge=…, so that their tellings have their own money. */
export async function welcomeJudge() {
  const code = new URLSearchParams(location.hash.slice(1)).get('judge');
  if (!code) return;
  history.replaceState(null, '', location.pathname);
  await api.join(code);
}
