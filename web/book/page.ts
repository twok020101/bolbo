import type { Block } from '../../shared/book.ts';
import { countWords } from '../../shared/sentences.ts';
import { add, cut, join, type Line, newLine, whole } from './line.ts';
import { follow } from './markup.ts';
import { LIMITS, refuse } from './refuse.ts';

/** Walks through the pages of a book and writes down their text. Only plain text leaves. */

/** A block on its way in. */
export type Draft = Line & {
  k: Block['k'];
  /** Of a heading, from 1 to 6, to tell chapters from what is inside them. */
  level?: number;
  notes?: Block['notes'];
  /** One line of a poem that has an element for each line. The next one joins it. */
  open?: boolean;
};

export type Pages = {
  blocks: Draft[];
  words: number;
  /** Where each place that a link can lead to is, by `file#id`: its first block, and the one after its last. */
  places: Map<string, [from: number, to: number]>;
};

/** How the text inside an element is written. */
type Style = { k: 'p' | 'quote' | 'verse' | 'heading'; level?: number; italic: boolean; typed: boolean };

const SKIPPED = new Set(
  'head,script,style,template,noscript,nav,svg,math,iframe,object,embed,form,audio,video,figcaption'.split(
    ',',
  ),
);
const BLOCKS = new Set(
  'body,main,article,section,header,footer,aside,div,center,p,h1,h2,h3,h4,h5,h6,blockquote,pre,ul,ol,li,dl,dt,dd,table,caption,tr,figure,address'.split(
    ',',
  ),
);
const VERSE = /(?<![\w-])(poem|poetry|verse|stanza)(?![\w-])/i;
const QUOTE = /(?<![\w-])(blockquote?|letter|epigraph)(?![\w-])/i;
/** What the makers of the file wrote about themselves and their licence. */
const NOT_THE_WRITERS = /\bpg-boilerplate\b|\bws-noexport\b|\blicen[sc]e/i;
const PAGE_NUMBER = /\b(ws-)?page-?(num|number|no|break)\b/i;
/** The mark of a footnote: 1, [1], *, † or a. */
const NOTE_MARK = /^[[(]?(\d{1,3}|[*†‡]+|[a-z])[\])]?$/i;
/** "[Pg 12]". Something longer under such a name is the text that comes after the page break. */
const LONGEST_NUMBER = 10;
const NOT_THE_WRITERS_NAME = /project gutenberg/i;
/** A line of stars or dashes between two scenes. Not "“…?”", which is someone who has no words. */
const ORNAMENT = /^[^\p{L}\p{N}?!…"“‘']+$/u;
/** No line of a poem is this long, in letters. */
const LONG_LINE = 120;
const LONG_TITLE = 80;

export const newPages = (): Pages => ({ blocks: [], words: 0, places: new Map() });

/** Adds what is on this page to `pages`. `file` is its name in the book. */
export function readPage(page: Document, file: string, pages: Pages): void {
  let lines = [newLine()];
  let pictures = 0;
  /** The number of a printed page was the last thing we met. */
  let pageEnded = false;

  /** Ends the block that is being written. */
  function close(style: Style): void {
    for (const block of blocksOf(lines, style)) put(block, pages);
    lines = [newLine()];
    // After the paragraph that holds it, because nobody sees it and it would cut a sentence in two.
    for (; pictures > 0; pictures--) pages.blocks.push({ ...newLine(), k: 'pic' });
  }

  function write(text: string, style: Style, target?: string): void {
    const rows = style.typed ? text.split('\n') : [text];
    for (const [i, row] of rows.entries()) {
      if (i > 0) lines.push(newLine());
      const line = lines.at(-1);
      if (line) add(line, row, { italic: style.italic, target });
    }
    if (text.trim()) pageEnded = false;
  }

  function readElement(element: Element, style: Style, depth: number): void {
    const name = element.localName;
    const from = pages.blocks.length;
    if (name === 'br') {
      // The makers of a file also break the line where a printed page ended.
      if (pageEnded) write(' ', style);
      else lines.push(newLine());
    } else if (name === 'hr') {
      close(style);
      putGap(pages);
    } else if (name === 'img') {
      // A picture of the first letter of a chapter says which letter it is.
      const letter = element.getAttribute('alt')?.trim() ?? '';
      if (/^["“‘]?\p{L}$/u.test(letter)) write(letter, style);
      else pictures++;
    } else if (name === 'a' && NOTE_MARK.test(element.textContent?.trim() ?? '')) {
      const link = follow(file, element.getAttribute('href'));
      write(element.textContent ?? '', style, link?.id ? `${link.file}#${link.id}` : '');
    } else if (BLOCKS.has(name)) {
      close(style);
      const inside = styleOf(element, style);
      readAll(element, inside, depth);
      close(inside);
      const last = pages.blocks.at(-1);
      // The end of a stanza, if its lines were elements.
      if (last?.open && element.querySelector('p, div')) last.open = false;
    } else {
      // The cells of a table are words in a row.
      if (name === 'td' || name === 'th') write(' ', style);
      readAll(element, name === 'i' || name === 'em' ? { ...style, italic: true } : style, depth);
    }
    const id = element.id || element.getAttribute('name');
    if (id) pages.places.set(`${file}#${id}`, [from, Math.max(from + 1, pages.blocks.length)]);
  }

  function readAll(parent: Element, style: Style, depth: number): void {
    if (depth > LIMITS.depth) refuse('broken');
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
        write(node.nodeValue ?? '', style);
      } else if (isPageNumber(node)) pageEnded = true;
      else if (isWriting(node)) readElement(node, style, depth + 1);
    }
  }

  const start: Style = { k: 'p', italic: false, typed: false };
  pages.places.set(`${file}#`, [pages.blocks.length, pages.blocks.length + 1]);
  readElement(page.body ?? page.documentElement, start, 0);
  close(start);
}

const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;
const classOf = (element: Element) => element.getAttribute('class') ?? '';

const isPageNumber = (node: Node): boolean =>
  isElement(node) &&
  (PAGE_NUMBER.test(classOf(node)) || node.getAttribute('epub:type') === 'pagebreak') &&
  (node.textContent?.trim().length ?? 0) <= LONGEST_NUMBER;

const isWriting = (node: Node): node is Element =>
  isElement(node) &&
  !SKIPPED.has(node.localName) &&
  !NOT_THE_WRITERS.test(classOf(node)) &&
  !/^pg-(machine-)?(header|footer)$/.test(node.id);

function styleOf(element: Element, around: Style): Style {
  const name = element.localName;
  if (/^h[1-6]$/.test(name)) return { ...around, k: 'heading', level: Number(name[1]) };
  if (name === 'pre') return { ...around, k: 'verse', typed: true };
  if (VERSE.test(classOf(element))) return { ...around, k: 'verse' };
  if (name === 'blockquote' || QUOTE.test(classOf(element))) return { ...around, k: 'quote' };
  if (around.k === 'p' && isTitle(element)) return { ...around, k: 'heading', level: 3 };
  return around;
}

/** A short line in bold in the middle of the page is a heading, whatever the file calls it. */
function isTitle(element: Element): boolean {
  const style = element.getAttribute('style') ?? '';
  if (element.localName !== 'center' && !/text-align:\s*center/i.test(style)) return false;
  const text = element.textContent?.trim() ?? '';
  return text.length <= LONG_TITLE && element.querySelector('b, strong')?.textContent?.trim() === text;
}

/** What was written in one element. Line breaks make a verse of short lines, and paragraphs of long ones. */
function blocksOf(written: Line[], { k, level }: Style): Draft[] {
  const lines = written.map(whole).map((line) => ({ ...line, t: line.t.trimEnd() }));
  const full = lines.filter((line) => line.t);
  const [first, ...others] = full;
  if (!first) return [];
  if (k === 'heading')
    return [{ ...others.reduce((a, b) => join(a, ' ', b), first), k: levelKind(level), level }];
  if (k === 'verse') return [{ ...stanzas(lines), k }];
  if (others.length === 0) return [{ ...first, k }];
  if (full.every((line) => line.t.length <= LONG_LINE)) return [{ ...stanzas(lines), k: 'verse' }];
  const paragraphs = [first];
  for (const line of others) {
    const last = paragraphs.at(-1);
    // A break in the middle of a sentence is where the printed page ended.
    if (last && !/[.?!।॥…:]["'”’)]*$/.test(last.t)) paragraphs.splice(-1, 1, join(last, ' ', line));
    else paragraphs.push(line);
  }
  return paragraphs.map((line) => ({ ...line, k }));
}

const levelKind = (level = 1): Block['k'] => (level <= 2 ? 'h2' : 'h3');

/** The lines of a verse, with one empty line where there were some. */
function stanzas(lines: Line[]): Line {
  let verse: Line | undefined;
  let gap = false;
  for (const line of lines) {
    if (line.t) verse = verse ? join(verse, gap ? '\n\n' : '\n', line) : line;
    gap = !line.t;
  }
  return verse ?? newLine();
}

function put(block: Draft, pages: Pages): void {
  const { blocks } = pages;
  if (NOT_THE_WRITERS_NAME.test(block.t)) return;
  if (ORNAMENT.test(block.t)) {
    putGap(pages);
    return;
  }
  pages.words += countWords(block.t);
  if (pages.words > LIMITS.words || blocks.length >= LIMITS.blocks) refuse('too-big');

  const oneLine = block.k === 'verse' && !block.t.includes('\n');
  const last = blocks.at(-1);
  if (oneLine && last?.open) {
    blocks.splice(-1, 1, { ...last, ...join(last, '\n', block) });
    return;
  }
  let rest = block;
  while (rest.t.length > LIMITS.letters) {
    const space = rest.t.lastIndexOf(' ', LIMITS.letters);
    const at = space > 0 ? space : LIMITS.letters;
    blocks.push({ ...rest, ...cut(rest, at, rest.t.length) });
    rest = { ...rest, ...cut(rest, 0, at) };
  }
  blocks.push({ ...rest, open: oneLine });
}

/** Two in a row are one. */
function putGap({ blocks }: Pages): void {
  if (blocks.at(-1)?.k !== 'gap') blocks.push({ ...newLine(), k: 'gap' });
}
