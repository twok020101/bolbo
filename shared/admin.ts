/** What the owner's page shows and changes, at /api/admin/. It needs ADMIN_KEY, sent in the header `x-admin-key`. */

import type { Audience, BookState, Review } from './api.ts';

export type AdminPage = {
  /** Every post for everyone, and whatever is hidden. A family telling is here only if someone reported it. */
  posts: {
    id: string;
    name: string;
    /** The id of a book on the shelf, or the title of an uploaded one. */
    story: string;
    part: number;
    audience: Audience;
    review: Review;
    reports: number;
    at: number;
    /** What was said, so that it can be judged. */
    words: string;
  }[];
  /** Uploaded books. Those that wait for a decision come first. */
  books: {
    id: string;
    title: string;
    author: string;
    lang: string;
    words: number;
    state: Exclude<BookState, 'sending'>;
    at: number;
    /** Who uploaded it, '' if they never gave a name. */
    name: string;
    /** How many videos everyone will see as soon as it is approved. */
    videos: number;
    /** The first lines. */
    start: string;
  }[];
  pots: PotState[];
  today: { people: number; finished: number; shared: number; hearts: number; asks: number; reports: number };
};

/** Money that may be spent: paise for 'sarvam:…', cents for 'draw:…'. */
export type PotState = {
  /** Who spends it, 'sarvam:public', or what it is for when it serves everyone, 'sarvam:translation'. */
  id: string;
  /** 0 when every paid call from it is stopped. */
  enabled: number;
  dayUsed: number;
  dayCap: number;
  totalUsed: number;
  totalCap: number;
};

export type Decision = { review: 'approved' | 'removed' };
/** A refused book can still be read by its owner, and told to their family. */
export type BookDecision = { state: 'approved' | 'refused' };
export type PotSize = Pick<PotState, 'dayCap' | 'totalCap'>;
export type Spending = { allowed: boolean };
