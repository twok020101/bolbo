/**
 * The files in stories/<id>/, beside book.json, which is in book.ts. Adding a book means adding a folder, with no code
 * changes. What we retold has part-N.json for each section. A whole book has chapter-N.json, and cue-N.json for each
 * section that can be told.
 */

export type Lang = 'hi' | 'en';
export type Both = Record<Lang, string>;

/** part-N.json: a section that we retold, with its words. */
export type Part = Cue & {
  /** Under the title: the writer, that it is retold, and how long it takes. */
  credit: Both;
  /** Paragraphs. `{word|meaning}` marks a word that opens its meaning when tapped. */
  text: Record<Lang, string[]>;
  /** By the number of a paragraph: who says each piece of speech in it, as in `Block`, or one name for all of them. */
  who?: Record<number, string[]>;
};

/** What a telling of one section needs. */
export type Cue = {
  /** The line it stops on. */
  last: Both;
  /** The book until there, in a few words, for someone who comes from a video of it. Missing in an uploaded book. */
  soFar?: Both;
  /** One way to begin: "So there were these two brothers…" */
  start: Both;
  /** Asked after the telling. The answer is one thing that can be drawn, never a person. */
  question: Both;
  /** Names in the story, so that speech to text spells them right. */
  names: string[];
  /** In story order. */
  scenes: SceneWords[];
  /** Only in an uploaded book: what this section tells is not for everyone. */
  onlyFamily?: true;
};

export type SceneWords = {
  id: string;
  /** For the model: what happens here, in one English sentence. */
  when: string;
  /**
   * Used when both models fail: the scene with the most matches wins. Each matches at the start of a word, in any
   * case, and may hold a space. Hindi, English and Hindi in Latin letters. Compare in NFC, as these files are.
   */
  keywords: string[];
};

/** What a puppet of someone would be. */
export const SHAPES = [
  'boy',
  'girl',
  'man',
  'woman',
  'old_man',
  'old_woman',
  'animal',
  'bird',
  'being',
] as const;
export type Shape = (typeof SHAPES)[number];

/** Everyone is drawn in these three, and there is no time for more. */
export type Pose = 'stand' | 'act' | 'low';

/** people.json: who is in a whole book. Everyone keeps their id in every chapter. Real people are not in it. */
export type Person = {
  /** 'p1', 'p2' and so on. */
  id: string;
  /** Their name in Latin letters. */
  latin: string;
  /** What a Hindi book calls them. In a book that is in Hindi, copied from the text. */
  hindi: string;
  shape: Shape;
  /** For the artist, in English: clothes and hair, or fur and size. */
  looks: string;
  /** How tall their own drawing stands, in percent of the stage. Only for someone who isn't as tall as their shape. */
  h?: number;
  /** How wide their own drawing is in each pose, as a part of its height. scripts/cut-people.ts measures it. */
  wide?: Record<Pose, number>;
};

/** guests.json: who can be met after a section, to talk with. Only people whom someone wrote about, never a real person. */
export type Guest = {
  /** The one in people.json, where there is one. */
  id: string;
  name: Both;
  /** A picture of theirs, named as in stage-N.json, and how tall they are. */
  picture: string;
  h: number;
  /** Sarvam's voice for English, and the one for all the languages of India. */
  voice: Both;
  /** For the model: who they are, and how they talk. */
  who: string;
  /** Whose “I” the pages are, as they would say it, such as “your little brother”. Missing when it is theirs or nobody's. */
  toldBy?: string;
  /**
   * What they lived through in each section, by its number, told to them as “you”. For someone at the middle of a story
   * that another tells. Read instead of its pages, the model no longer takes that one's “I” for theirs.
   */
  lived?: Record<string, string>;
  manner: string;
  /** Where they are in the book. Missing when they are in all of it. */
  chapters?: number[];
  sections?: number[];
};

/** cast.json: the characters that are redrawn the way each teller sees them. */
export type Character = {
  /** The id of its actors in stage-N.json. */
  id: string;
  /** Who it is, in English, for the artist. */
  who: string;
  /** The picture with all its poses, on a background that no puppet has the colour of. */
  sheet: string;
  /** Of the sheet, such as '4:3'. */
  shape: string;
  /** How it looks on the sheet, so that the artist knows what to replace. */
  now: { clothes: string; hair: string; face: string };
  /** Left, top, right and bottom, from 0 to 1, by the name of the picture. */
  poses: Record<string, [left: number, top: number, right: number, bottom: number]>;
};

/** stage-N.json: who is on stage in each scene, and what they do. */
export type Stage = {
  /** By scene id. */
  scenes: Record<string, Actor[]>;
  /**
   * Who comes on when the teller names them in a scene that is without them. This is their place on the right. When that
   * is taken, they come from the left.
   */
  cast?: Actor[];
  /** The last scene: someone from the story hears the teller's answer. */
  answer: Actor[];
  /** A small picture that helps someone who has stopped talking. */
  hint: string;
  /** Pictures beside the text, by paragraph number. */
  art: Record<string, string>;
};

/** The teller's own words, large. */
export const EMPTY_STAGE: Stage = { scenes: {}, answer: [], hint: '', art: {} };

export type Move =
  | 'left'
  | 'right'
  | 'drop'
  | 'press'
  | 'hang'
  | 'lift'
  | 'hop'
  | 'wag'
  | 'droop'
  | 'lean'
  | 'kick'
  | 'slip'
  | 'creep'
  | 'flutter'
  | 'nod'
  | 'look'
  | 'sob'
  | 'jump'
  | 'bump'
  | 'drift'
  | 'off-left'
  | 'off-right';

/**
 * A puppet or a thing. Places and sizes are percentages of the stage.
 * Two in one scene with the same `id` are two poses of it: when one enters, the one before it leaves.
 */
export type Actor = {
  id: string;
  /**
   * A file in pictures/, without its ending. Another story's is `bade-bhai-sahab/boy`. Until there is a picture, whoever
   * should be seen stays away, and a scene without anyone shows the teller's words, large.
   */
  picture: string;
  x: number;
  /** Distance from the floor, for things that stand. */
  y?: number;
  /** Distance from the top, for things that hang. */
  top?: number;
  h: number;
  hang?: boolean;
  flip?: boolean;
  /** Held up on a rod: people and animals. */
  rod?: boolean;
  /** Nods with the voice. */
  voice?: boolean;
  enter?: Move;
  /** Words that bring it in, in every language people may use. Without them it enters with the scene. */
  on?: string[];
  /** Seconds after the scene starts, when none of the words was said. */
  by?: number;
  acts?: { move: Move; on?: string[]; by?: number }[];
  /** Small moves for when the teller talks on and none of the words above are said. */
  idle?: Move[];
};
