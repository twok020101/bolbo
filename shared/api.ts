/** What travels between web/api.ts and worker/routes/. The addresses are in docs/contracts.md. */

import type { ChapterInfo, Section, Spot, Translated } from './book.ts';
import type { Cut } from './cut.ts';
import type { Seen } from './guests.ts';
import type { Language } from './languages.ts';
import type { Both, Character, Stage } from './story.ts';
import type { Film, Telling, Word } from './telling.ts';

/** 'me' until its teller chooses who may see it. */
export type Audience = 'me' | 'family' | 'everyone';
/** 'held' waits for the owner. 'removed' is hidden from everyone but its teller. */
export type Review = 'held' | 'passed' | 'approved' | 'removed';

/** `ai` for a storyteller of ours who is a computer. Every screen says so beside their name. */
export type Teller = { id: string; name: string; ai?: true };

/** One row on a person's own page. */
export type MyTelling = {
  id: string;
  story: string;
  part: number;
  /** Only when someone uploaded the book. It stays when the book is deleted. */
  title?: string;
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

/** All that anyone gets to know of an uploaded book from a video of it. Never the book's own lines. */
export type BookOfTelling = {
  title: string;
  author: string;
  question: Both;
  /** What stands on stage, when it has been made: the same as stage-N.json and cast.json of a book on the shelf. */
  stage?: Stage;
  cast?: Character[];
  /** What it tells is not for everyone. */
  onlyFamily?: true;
};

export type TellingView = {
  telling: Telling;
  /** Only when someone uploaded the book. `opens` is false for everyone but its owner, and once it is deleted. */
  book?: BookOfTelling & { opens: boolean };
  teller: Teller;
  mine: boolean;
  followed: boolean;
  hearted: boolean;
  /** Its words can be shown in another language. */
  readable: boolean;
  /** It can speak another language: in a voice like its teller's, because they allowed it, or in that of an AI storyteller. */
  likeness: boolean;
  /** Only after this person has tapped the heart. */
  hearts?: number;
  asked: boolean;
  /** The same teller's next part, if this person may see it. */
  next?: string;
  /** How many parts the film has that this is one of: its teller told everyone some that follow each other. */
  film?: number;
  audience: Audience;
  review: Review;
};

/** How far someone got in a telling, in milliseconds, and whether they followed its teller from there. */
export type Watched = { heard: number; followed: boolean };

export type Feed = { ids: string[]; first: TellingView[] };
export type PersonPage = { teller: Teller; followed: boolean; tellings: TellingView[] };
/** Parts of one book that follow each other, told by one person, to watch as one film. */
export type StoryFilm = { teller: Teller; story: string; parts: number[] };
export type Family = { teller: Teller; ids: string[] };
/** `book` only when someone uploaded it. */
export type FamilyVideo = { film: Film; book?: BookOfTelling };

/** A section of a book in another language. */
export type TranslatedSection = {
  /** Where the first sentence is in its chapter. */
  from: Spot;
  /** The sentences of each block from there on, with the same spaces after them as in the original. */
  blocks: Translated;
  /**
   * The numbers, in the chapter, of the blocks where something couldn't be translated and is still in the original.
   * Asking again tries only that. Empty when all is well.
   */
  left: number[];
  /** Why something is left. */
  why?: Refusal;
};

/** A word that a reader tapped. The numbers of its block and sentence are those in the chapter. */
export type AskWord = {
  block: number;
  sentence: number;
  word: string;
  lang: Language;
  /** The language of the page they read. Without it, the book's own. */
  page?: string;
};
/** One line of at most 8 words, in the language that was asked for. */
export type WordMeaning = { meaning: string };

/** What a voice should read: the breath that begins at this place, on a page in this language. */
export type AskAloud = Omit<AskWord, 'word' | 'page'> & {
  /** Of that sentence, where another voice begins inside it. Otherwise 0. */
  letter?: number;
  /** Only the word that begins there, for someone who reads aloud and is stuck on it. */
  isWord?: true;
};
/** What was heard of someone who reads aloud, since they last rested. `isLast`: they rest now, and it won't change. */
export type HeardSoFar = { text: string; isLast: boolean };
/** The code with which such a line is closed when something went wrong. The reason is a `Refusal`. */
export const LINE_REFUSED = 4000;

/** Where someone stopped reading, and the language they read in. */
export type AskSoFar = { at: Spot; lang: Language };
/** What happened until there. `sound` is an MP3 in base64, missing when the voice could not be made. */
export type SoFarSaid = { says: string; lang: Language; sound?: string };

/** What someone asks about the pages they have read. `at` is the first sentence that they haven't. */
export type AskBook = {
  at: Spot;
  /** To be answered in. */
  lang: Language;
  /** The language in which they read what we retold. */
  page?: string;
  asked: string;
};
/** Without `says`, the pages they have read don't tell. */
export type BookSaid = {
  says?: string;
  lang: Language;
  /** An MP3 in base64. Missing when the voice could not be made. */
  sound?: string;
  /** Where the book says it, in the writer's words, and the language of those. */
  where?: { chapter: number; at: Spot; line: string; lang: string };
  /** Bolbo itself says this, because the reader may need a person who is near. */
  isCare?: true;
};

/** One line of a talk with someone from a book. `me` is the reader. */
export type Talked = { by: 'me' | 'them'; text: string };
/** What was said until now, the oldest first. Empty when they have only sat down. */
export type TalkOn = {
  lang: Language;
  /** The language in which they read what we retold. */
  page?: string;
  talk: Talked[];
};
/** What Saaras heard, and in which language. `text` is '' when nobody said anything. */
export type HeardTalk = { text: string; lang?: Language };
export type Reply = {
  says: string;
  lang: Language;
  /** An MP3 in base64. Missing when the voice could not be made. */
  sound?: string;
  /** They said goodbye. */
  isOver: boolean;
  /** Bolbo itself says this, because the reader may need a person who is near. */
  isCare?: true;
};

/** One question about a section that was read, asked by someone from the book, and what they tell once it is answered. */
export type Recall = {
  asks: string;
  tells: string;
  /** Where the book says it, in the writer's words. */
  line: string;
  /** Both as an MP3 in base64. Missing when the voice could not be made. */
  sound?: { asks: string; tells: string };
};
/** Whether they still knew it, for when it is asked again. Nobody is shown this. */
export type Recalled = { knew: boolean; care?: Reply };

/** A heading, a paragraph or a quotation of a paper page. */
export type PaperLine = { k: 'h2' | 'p' | 'quote'; t: string };
/** What Sarvam read on one photo. No lines when there are no words on it. */
export type ReadPhoto = { lines: PaperLine[] };

/** What starts an upload, or goes on with it. The title and the author are in the language of the book. */
export type NewBook = {
  /** Made by the phone, which knows the book by it too. */
  id: string;
  title: string;
  /** '' if nobody knows. */
  author: string;
  /** Two or three letters, such as 'hi'. */
  lang: string;
  chapters: ChapterInfo[];
  sections: Omit<Section, 'tellable'>[];
};

/** 'sending' until every chapter has arrived. 'waiting' until the owner of Bolbo has looked at it. */
export type BookState = 'sending' | 'waiting' | 'approved' | 'refused';

/** A book that this person uploaded. Its videos can be shown to everyone only while it is 'approved'. */
export type MyBook = {
  id: string;
  title: string;
  author: string;
  lang: string;
  words: number;
  state: BookState;
  at: number;
};

/** `has` are the chapters that have arrived. */
export type SentBook = MyBook & { has: number[] };

/** What a section of an uploaded book needs so that its owner can tell it. */
export type Prepared =
  | {
      tellable: true;
      start: Both;
      question: Both;
      /** Empty when nothing of it should be drawn. */
      stage: Stage;
      /** What it tells is not for everyone, and neither is a video of it. */
      onlyFamily: boolean;
    }
  /** Holy texts are only for reading: this section, or `all` of the book. */
  | { tellable: false; all: boolean };

/** Who can be talked with after a section of an uploaded book. `never`: it is a book without made-up people. */
export type Met = { guests: Seen[]; never: boolean };

/** Every refusal has one of these. The screens turn it into words. */
export type Refusal =
  | 'bad' // the request made no sense
  | 'gone' // not found, or not theirs to see
  | 'day' // this person's tellings for today are used up
  | 'full' // Bolbo's spending for today is used up
  | 'books' // this person has uploaded as many books as one may
  | 'busy' // too many requests, or the same step is already running
  | 'resting' // the credits at Sarvam or OpenRouter are used up, until somebody adds more
  | 'failed'; // a service did not answer
