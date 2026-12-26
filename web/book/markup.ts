import { tidy } from './line.ts';
import { LIMITS, refuse } from './refuse.ts';

/** Turns the files of a book into documents. They are only read, never shown, so nothing in them runs or loads. */

/** Every browser knows this one by name, with its &nbsp; and &mdash;, and never fetches it. */
const DOCTYPE =
  '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">';
/** These may be left open in HTML, and then they are not inside each other. */
const LEFT_OPEN = /^<(?:p|li|dt|dd|tr|td|th|br|img|hr|link|meta|input|col|wbr)\b/i;

/** A page of the book. Pages with mistakes are read the way a browser reads the web. */
export function parsePage(source: string): Document {
  const text = withoutDoctype(source);
  checkTags(text);
  const parser = new DOMParser();
  const page = parser.parseFromString(DOCTYPE + text, 'application/xhtml+xml');
  if (!isWrong(page)) return page;
  if ((text.match(/<[a-z]/gi)?.length ?? 0) > LIMITS.looseTags) refuse('broken');
  return parser.parseFromString(text, 'text/html');
}

/** The files that say what is in the book. */
export function parseXml(source: string): Document {
  const text = withoutDoctype(source);
  checkTags(text);
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  return isWrong(xml) ? refuse('broken') : xml;
}

export const all = (within: Document | Element, name: string): Element[] => [
  ...within.getElementsByTagNameNS('*', name),
];

export const textOf = (element: Element | undefined): string => tidy(element?.textContent ?? '').trim();

/** Where a link in `file` leads: a file in the book, and a place in it. Undefined when it leads out of the book. */
export function follow(file: string, href: string | null): { file: string; id: string } | undefined {
  try {
    const { protocol, pathname, hash } = new URL(href ?? '', `book://book/${file}`);
    if (protocol !== 'book:') return;
    return { file: decodeURIComponent(pathname.slice(1)), id: decodeURIComponent(hash.slice(1)) };
  } catch {
    return;
  }
}

const isWrong = (document: Document) => all(document, 'parsererror').length > 0;

/** Drops the file's own DOCTYPE, and with it any short name that it gives to a billion letters. */
function withoutDoctype(source: string): string {
  const text = source.replace(/^\s*<\?xml[^>]*\?>/, '');
  const from = text.search(/<!DOCTYPE/i);
  if (from < 0) return text;
  let to = text.indexOf('>', from);
  const inside = text.indexOf('[', from);
  if (inside >= 0 && inside < to) {
    const closed = text.indexOf(']', inside);
    to = closed < 0 ? -1 : text.indexOf('>', closed);
  }
  return to < 0 ? text.slice(0, from) : text.slice(0, from) + text.slice(to + 1);
}

/** Before the browser's own parser: 100,000 tags inside each other keep it busy for minutes. */
function checkTags(text: string): void {
  let tags = 0;
  let depth = 0;
  for (let from = text.indexOf('<'); from >= 0; from = text.indexOf('<', from)) {
    const to = text.indexOf('>', from);
    if (to < 0) return;
    const tag = text.slice(from, Math.min(to, from + 12));
    if (++tags > LIMITS.tags) refuse('too-big');
    if (tag.startsWith('</')) depth = Math.max(0, depth - 1);
    else if (/^<[a-z]/i.test(tag) && text[to - 1] !== '/' && !LEFT_OPEN.test(tag)) depth++;
    if (depth > LIMITS.depth) refuse('broken');
    from = to;
  }
}
