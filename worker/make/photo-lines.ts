import type { PaperLine } from '../../shared/api.ts';
import type { FoundBlock } from '../paid/sarvam.ts';

/** What stands around the text of a book, and what Sarvam writes about a picture in its own words. */
const NOT_THE_TEXT =
  /header|footer|footnote|page-number|folio|table|caption|image|photo|chart|diagram|formula|advert|signature|stamp/;
const TITLE = /title|headline/;

/** The words of a page in the order they are read. */
export function linesOf(blocks: FoundBlock[]): PaperLine[] {
  return blocks
    .toSorted((a, b) => a.reading_order - b.reading_order)
    .map(({ layout_tag, text }) => ({
      tag: layout_tag.toLowerCase().replace(/[\s_]+/g, '-'),
      t: plain(text),
    }))
    .filter(({ tag, t }) => /\p{L}/u.test(t) && !NOT_THE_TEXT.test(tag))
    .map(({ tag, t }): PaperLine => ({ k: TITLE.test(tag) ? 'h2' : tag === 'quote' ? 'quote' : 'p', t }));
}

/**
 * One line, without marks of layout. A word that was cut at the end of a line is whole again.
 * Scripts without small letters keep the hyphen: there it often belongs to the word, as in राज-कर्मचारी.
 */
const plain = (text: string): string =>
  text
    .replace(/<[^<>]+>/g, ' ')
    .replace(/^#+\s+/gm, '')
    .replace(/\*\*|__/g, '')
    .replace(/(\p{Ll})[-\u00ad]\s*\n\s*(?=\p{Ll})/gu, '$1')
    .replace(/(\p{Lo}\p{M}*-)\s+(?=\p{Lo})/gu, '$1')
    .replace(/[\s\p{Cc}]+/gu, ' ')
    // Print often has a gap before the danda, and then it can start a line on its own.
    .replace(/ (?=[।॥])/g, '')
    .trim()
    .normalize('NFC');
