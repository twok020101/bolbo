const DAY = 24 * 3600_000;

/** Counted from 1970, by the clock of this phone, so that tomorrow begins at its midnight. */
export const dayOf = (time = new Date()): number =>
  Math.floor((time.getTime() - time.getTimezoneOffset() * 60_000) / DAY);
