import { newStore } from '../store.ts';

/** How someone likes their pages, in every book. */
export type Letters = {
  /** From 0 to 3. */
  size: number;
  night: boolean;
};

const NAME = 'bolbo-letters';
const saved = localStorage.getItem(NAME);
const letters = newStore<Letters>(saved ? JSON.parse(saved) : { size: 1, night: false });

export const useLetters = letters.use;

export function setLetters(change: Partial<Letters>): void {
  const next = { ...letters.get(), ...change };
  localStorage.setItem(NAME, JSON.stringify(next));
  letters.set(next);
}
