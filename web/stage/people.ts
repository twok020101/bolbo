/**
 * The people whom we drew for one book, each under their id, such as p1-stand. files.ts fetches this list with the first
 * stage that needs it, so that the app starts without it.
 */

const drawn = import.meta.glob<string>('../../stories/*/pictures/p[0-9]*.webp', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});

/** The address of this picture or shadow. '' when we have not drawn this person. */
export const personOf = (story: string, picture: string): string =>
  drawn[`../../stories/${story}/pictures/${picture}.webp`] ?? '';
