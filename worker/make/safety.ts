import type { TellingRow } from '../db.ts';
import type { Bindings } from '../env.ts';

/** Nothing is checked yet, so every post waits for the owner. */
export const isSafe = async (_env: Bindings, _telling: TellingRow): Promise<boolean> => false;
