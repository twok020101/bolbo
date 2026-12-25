/** Limits that both the browser and the server keep to. Times are in seconds, sizes in bytes. */

export const TALK = 45;
export const TALK_IN_ALL = 120;
export const ANSWER_TALK = 10;
/** An answer is sent in one piece, so it can't be longer than this. */
export const ANSWER_IN_ALL = 20;

/** Saaras refuses sound over 30 s. */
export const PIECE = 28;
/** The telling is pieces 0 to 5. The answer is always piece 6. */
export const ANSWER_PIECE = 6;
export const PIECE_BYTES = 1_000_000;
/** The longest video at 8 KB a second. Anyone can fill our storage with these, so there is little room above it. */
export const VOICE_BYTES = 1_250_000;

/** Of someone's speech, to make a voice like theirs. Sarvam takes 5 to 15, and the ends are cut at whole frames. */
export const SAMPLE = { least: 5.5, most: 14 };

/** Silence after an answer, so the drawing has time on screen. */
export const TAIL = 4;

export const TYPED_LETTERS = 300;
export const ANSWER_LETTERS = 40;
export const NAME_LETTERS = 24;
