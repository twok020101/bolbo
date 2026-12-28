import { type Block, compareSpots, type Spot } from '../../shared/book.ts';
import { nameOf } from '../../shared/casts.ts';

/** Whom a reader may have forgotten: those who spoke last before this place in the chapter, the last one first. */
export function peopleBefore(book: string, blocks: Block[], at: Spot, most: number): string[] {
  const said = blocks
    .filter((_, i) => compareSpots([i, 0], at) < 0)
    .flatMap(({ who = [] }) => who)
    .toReversed();
  // Someone in the crowd has no name to ask for.
  return [...new Set(said)].filter((who) => nameOf(book, who, true)).slice(0, most);
}

/** "the White Rabbit", but "Alice": as the English page itself calls them. */
export function withThe(name: string, blocks: Block[]): string {
  const called = `the ${name}`;
  return blocks.some(({ t }) => t.toLowerCase().includes(called.toLowerCase())) ? called : name;
}
