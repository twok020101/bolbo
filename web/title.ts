import { useEffect } from 'preact/hooks';
import type { Lang } from '../shared/story.ts';
import type { Route } from './route.ts';
import { useLang } from './session.ts';
import { bookOf, titleOf } from './stories.ts';
import { words } from './words.ts';

function nameOf(route: Route, lang: Lang): string {
  const { places, remember, paper, me, family } = words[lang];
  switch (route.at) {
    case 'open':
      return '';
    case 'books':
      return places.books;
    case 'watch':
      return places.watch;
    case 'me':
      return me.title;
    case 'remember':
      return remember.enter;
    case 'paper':
      return paper.enter;
    case 'family':
    case 'invite':
      return family.title;
    case 'film':
      return bookOf(route.story)?.title[lang] ?? '';
    default:
      return titleOf(route.story, route.part, lang);
  }
}

/**
 * What the browser writes on its tab and in its history, and a screen reader says first. The server names only the page
 * that was opened, and that name would stay on every screen after it.
 */
export function useTitle(route: Route): void {
  const name = nameOf(route, useLang());
  useEffect(() => {
    document.title = name ? `${name} · Bolbo` : 'Bolbo';
  }, [name]);
}
