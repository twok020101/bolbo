/** What travels between web/api.ts and worker/routes/. The addresses are in docs/contracts.md. */

import type { Cut } from './cut.ts';
import type { Film, Telling, Word } from './telling.ts';

/** 'me' until its teller chooses who may see it. */
export type Audience = 'me' | 'family' | 'everyone';
/** 'held' waits for the owner. 'removed' is hidden from everyone but its teller. */
export type Review = 'held' | 'passed' | 'approved' | 'removed';

export type Teller = { id: string; name: string };

/** One row on a person's own page. */
export type MyTelling = {
  id: string;
  story: string;
  part: number;
  audience: Audience;
  review: Review;
  hearts: number;
  /** How many tapped "Phir kya hua?" and are waiting for the next part. */
  asks: number;
  /** The newest named person who liked it. */
  fan?: string;
  /** Set when this is an answer in someone else's family video. */
  replyTo?: string;
  at: number;
};

export type Me = { id: string; name: string; tellings: MyTelling[]; left: number };

export type StartTelling = { id: string; story: string; part: number; consent: number };
export type StartAnswer = { id: string; consent: number };

/** Times are in the recording: the telling, and then the answer, before anything is cut. */
export type Heard = { words: Word[]; fillers: Cut[] };

/** How many pieces the telling has. All of them were heard. */
export type Told = { pieces: number };

export type MakeTelling = {
  pieces: number;
  /** Everything taken out of the recording. */
  cuts: Cut[];
  /** Length of the final voice file. */
  secs: number;
  loud: string;
  /** When the answer starts in the final voice file. Missing if it was skipped. */
  answerAt?: number;
  /** An answer that was typed instead of spoken. */
  answerText?: string;
  /** A typed telling that could not be read aloud: captions and music only. */
  text?: string;
};

export type TellingView = {
  telling: Telling;
  teller: Teller;
  mine: boolean;
  followed: boolean;
  hearted: boolean;
  /** Only after this person has tapped the heart. */
  hearts?: number;
  asked: boolean;
  /** The same teller's next part, if this person may see it. */
  next?: string;
  audience: Audience;
  review: Review;
};

export type Feed = { ids: string[]; first: TellingView[] };
export type PersonPage = { teller: Teller; followed: boolean; tellings: TellingView[] };
export type Family = { teller: Teller; ids: string[] };
export type FamilyVideo = { film: Film };

/** Every refusal has one of these. The screens turn it into words. */
export type Refusal =
  | 'bad' // the request made no sense
  | 'gone' // not found, or not theirs to see
  | 'day' // this person's tellings for today are used up
  | 'full' // Bolbo's spending for today is used up
  | 'busy' // too many requests, or the same step is already running
  | 'failed'; // a service did not answer
