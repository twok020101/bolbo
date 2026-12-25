/** Why a file can't become a book. */
export type Reason = 'not-epub' | 'locked' | 'no-words' | 'too-big' | 'broken';

/** The only error that opening a book throws. */
export class BookError extends Error {
  readonly reason: Reason;
  constructor(reason: Reason) {
    super(`This book can't be opened: ${reason}`);
    this.name = 'BookError';
    this.reason = reason;
  }
}

export function refuse(reason: Reason): never {
  throw new BookError(reason);
}

/** Far more than a real book needs. A file made to harm the phone is stopped here, before it can. */
export const LIMITS = {
  file: 30_000_000,
  words: 250_000,
  /** How many files may be in the zip. */
  files: 3000,
  /** Bytes after unpacking: one file, and all that we read together. */
  unpacked: 4_000_000,
  unpackedInAll: 12_000_000,
  /** Tags in one file, and how deep they may be inside each other. */
  tags: 200_000,
  /** In a file with mistakes nobody can tell beforehand which tags are inside which, and a browser is slow at it. */
  looseTags: 20_000,
  depth: 200,
  blocks: 20_000,
  /** Letters in one block. A longer one is cut. */
  letters: 20_000,
};
