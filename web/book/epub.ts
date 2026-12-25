import type { Chapter, ChapterInfo } from '../../shared/book.ts';
import { chaptersOf, type Start } from './chapters.ts';
import { all, follow, parsePage, parseXml, textOf } from './markup.ts';
import { newPages, type Pages, readPage } from './page.ts';
import { BookError, refuse } from './refuse.ts';
import { openZip, type Zip } from './zip.ts';

/** What we take from an EPUB. Everything in it is plain text. */
export type OpenedBook = {
  /** As the file says, which is sometimes the name of a collection. */
  title: string;
  author: string;
  /** Two letters, such as 'hi'. */
  lang: string;
  chapters: (ChapterInfo & Chapter)[];
};

/** Opens an EPUB in the browser. The file itself never leaves the phone. Throws only a `BookError`. */
export async function readEpub(file: Blob): Promise<OpenedBook> {
  try {
    return await read(await openZip(file));
  } catch (error) {
    if (error instanceof BookError) throw error;
    console.warn(error);
    return refuse('broken');
  }
}

async function read(zip: Zip): Promise<OpenedBook> {
  await refuseLocked(zip);
  const container = parseXml((await zip.text('META-INF/container.xml')) ?? refuse('not-epub'));
  const listName = all(container, 'rootfile')[0]?.getAttribute('full-path') ?? refuse('not-epub');
  const list = parseXml((await zip.text(listName)) ?? refuse('not-epub'));
  const files = filesIn(list, listName);

  const pages = newPages();
  for (const reference of all(list, 'itemref')) {
    const item = files.get(reference.getAttribute('idref') ?? '');
    if (!item || item.isContents || reference.getAttribute('linear') === 'no') continue;
    const source = await zip.text(item.name);
    if (source) readPage(parsePage(source), item.name, pages);
    // Lets the screen move between two pages.
    await new Promise((resolve) => setTimeout(resolve));
  }

  const said = (name: string) => textOf(all(list, name)[0]).slice(0, 200);
  const book = { title: said('title'), lang: languageOf(said('language'), pages) };
  const chapters = chaptersOf(pages, await contentsOf(zip, [...files.values()], pages), book);
  if (chapters.length === 0) refuse('no-words');
  return { ...book, author: said('creator'), chapters };
}

type Item = { name: string; type: string; isContents: boolean };

function filesIn(list: Document, listName: string): Map<string, Item> {
  const files = new Map<string, Item>();
  for (const item of all(list, 'item')) {
    const name = follow(listName, item.getAttribute('href'))?.file;
    const isContents = /\bnav\b/.test(item.getAttribute('properties') ?? '');
    if (name) files.set(item.id, { name, type: item.getAttribute('media-type') ?? '', isContents });
  }
  return files;
}

/** Where the book's own list of contents says that its chapters start. */
async function contentsOf(zip: Zip, files: Item[], { places }: Pages): Promise<Start[]> {
  const start = (title: string, name: string, href: string | null): Start[] => {
    const to = follow(name, href);
    const place = to && (places.get(`${to.file}#${to.id}`) ?? places.get(`${to.file}#`));
    return place ? [{ title, at: place[0] }] : [];
  };

  const page = files.find((item) => item.isContents);
  const lists = page ? all(parsePage((await zip.text(page.name)) ?? ''), 'nav') : [];
  const list = lists.find((nav) => /\btoc\b/.test(nav.getAttribute('epub:type') ?? '')) ?? lists[0];
  if (page && list) {
    const starts = all(list, 'a').flatMap((a) => start(textOf(a), page.name, a.getAttribute('href')));
    if (starts.length > 0) return starts;
  }

  // The older kind of list.
  const older = files.find((item) => item.type === 'application/x-dtbncx+xml');
  const source = older && (await zip.text(older.name));
  if (!source) return [];
  return all(parseXml(source), 'navPoint').flatMap((point) =>
    start(textOf(all(point, 'text')[0]), older.name, all(point, 'content')[0]?.getAttribute('src') ?? null),
  );
}

/** Scrambled fonts are no lock: we don't read fonts. */
const FONTS_ONLY = new Set(['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']);

async function refuseLocked(zip: Zip): Promise<void> {
  if (['rights.xml', 'license.lcpl', 'sinf.xml'].some((name) => zip.has(`META-INF/${name}`)))
    refuse('locked');
  const source = await zip.text('META-INF/encryption.xml');
  if (!source) return;
  const locks = all(parseXml(source), 'EncryptedData');
  const isFont = (lock: Element) =>
    FONTS_ONLY.has(all(lock, 'EncryptionMethod')[0]?.getAttribute('Algorithm') ?? '');
  if (!locks.every(isFont)) refuse('locked');
}

/** Many Hindi books say that they are in English, because a program wrote that line. */
function languageOf(said: string, { blocks }: Pages): string {
  const sample = blocks
    .slice(0, 200)
    .map(({ t }) => t)
    .join(' ');
  const count = (letters: RegExp) => sample.match(letters)?.length ?? 0;
  const isHindi = count(/[\u0900-\u097f]/g) > count(/[a-z]/gi);
  const lang = codeOf(said) ?? 'en';
  return isHindi && lang === 'en' ? 'hi' : lang;
}

/** 'hin' and 'hi-IN' are 'hi'. Some books say "Hindi" in words, which looks like a code but is none. */
function codeOf(said: string): string | undefined {
  try {
    const { language } = new Intl.Locale(said);
    return language.length <= 3 ? language : undefined;
  } catch {
    return undefined;
  }
}
