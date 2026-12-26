/** Books that people upload. The phone and the server keep to the same limits. Sizes are in bytes. */

export const BOOKS_EACH = 3;
export const BOOK_WORDS = 250_000;
/** Of the title, and of the author. */
export const TITLE_LETTERS = 200;
export const CHAPTERS = 1000;
/** Chapter 12 has the sections 1201 to 1299. */
export const SECTIONS_IN_CHAPTER = 99;
/** In one chapter. */
export const BLOCKS = 20_000;
export const BLOCK_LETTERS = 20_000;

/** The list of chapters and sections that starts an upload. */
export const LIST_BYTES = 300_000;
/** The longest chapters have 12,000 words, which are about 220,000 bytes in Hindi. */
export const CHAPTER_BYTES = 1_000_000;
/** All chapters together. 250,000 words in Hindi are half of this. */
export const BOOK_BYTES = 9_000_000;

/** False for the books on the shelf. */
export const isUpload = (book: string): boolean => /^u_[0-9a-f]{32}$/.test(book);
