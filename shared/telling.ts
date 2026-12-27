/** What the server makes and the stage plays. Every time is in seconds in the final voice file. */

import type { Language } from './languages.ts';

export type Word = { w: string; s: number; e: number };

/** A stretch of words, by number, both ends included. `scene` is a scene of the part, or one of the two below. */
export type Line = { from: number; to: number; scene: string };

/** The teller's own thoughts: no puppets, big words. */
export const TELLER = 'teller';
/** The teller's answer to the question: always the last line. */
export const ANSWER = 'answer';

/** The one thing named in the answer. It starts as a word on a card, and turns over to a drawing. */
export type Thing = {
  said: string;
  state: 'drawing' | 'ready' | 'word';
  picture?: string;
  /** What it is in plain English. The stage has drawings of its own for much of what people name. */
  name?: string;
};

/** The feeling of a whole telling. */
export type Mood = 'funny' | 'scary' | 'tender' | 'sad' | 'exciting' | 'plain';

/** The teller's own puppets, by actor id: one picture with every pose, laid out as in the story's cast.json. */
export type Cast = Partial<Record<string, string>>;

/** How this telling looks, decided from the teller's own words. */
export type Look = {
  mood: Mood;
  /** How big the teller makes someone, by actor id. Missing means as usual. */
  size: Partial<Record<string, 'towering' | 'small'>>;
  /** They arrive later than the rest, or never. Without them the story's own puppets play. */
  cast?: Cast;
};

export type Telling = {
  v: 1;
  id: string;
  story: string;
  part: number;
  /** For the caption font and screen readers, such as 'hi-IN'. */
  lang: string;
  /** Nickname, '' if none yet. */
  by: string;
  audio: {
    url: string;
    secs: number;
    voice: 'own' | 'bolbo' | 'none';
    /** One digit, 0 to 9, for every 0.1 s. */
    loud?: string;
  };
  words: Word[];
  lines: Line[];
  /** When the answer starts. Missing if it was skipped. */
  answerAt?: number;
  thing?: Thing;
  /** Missing in tellings from before there were looks. */
  look?: Look;
};

/**
 * What was told, to read in another language. The puppets still follow the teller's own words, so there is one line here
 * for each of the telling's, at the same time and in the same scene.
 */
export type Subtitles = Pick<Telling, 'words' | 'lines'> & { lang: Language };

/** One telling, or a family video with the teller first. */
export type Film = Telling[];
