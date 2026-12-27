import type { Card } from '../book/again.ts';
import { dueIn } from '../book/again.ts';
import { lastBook } from '../book/kept.ts';
import { useOwnBooks } from '../book/library.ts';
import { shelf } from '../stories.ts';

/** What comes back today, of the book they are in before the others. Undefined while we look for their own books. */
export function useDue(): Card[] | undefined {
  const own = useOwnBooks();
  if (!own) return;
  const last = lastBook();
  return dueIn([...shelf, ...own].sort((a, b) => Number(b.id === last) - Number(a.id === last)));
}
