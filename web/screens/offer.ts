import { useEffect, useState } from 'preact/hooks';
import type { TellingView } from '../../shared/api.ts';
import { type Book, goesOn } from '../../shared/book.ts';
import { api } from '../api.ts';
import { tellerName } from '../names.ts';
import { useLang } from '../session.ts';

/** Whoever brought them here may have told the next section too. `from` is the telling they came from. */
export type Offer = { id: string; name: string; n: number };

export function useOffer(book: Book, from?: string): Offer | undefined {
  const lang = useLang();
  const [view, setView] = useState<TellingView>();
  useEffect(() => {
    // It is only an offer: without it the page is complete.
    if (from) api.telling(from).then(setView, () => undefined);
  }, [from]);

  if (!view?.next || view.mine || view.telling.story !== book.id) return undefined;
  const next = goesOn(book, view.telling.part);
  return next && { id: view.next, name: tellerName(view.teller, lang), n: next.n };
}
