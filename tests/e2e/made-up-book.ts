import { crc32, deflateRawSync } from 'node:zlib';

/** Makes small EPUBs for tests: a zip with a list of files, and pages in the order they are read. */

type Entry = {
  name: string;
  text: string /** What the zip says it unpacks to, when that is a lie. */;
  says?: number;
};

/** A zip with everything that a real one has, written by hand so that it can also be wrong. */
export function makeZip(entries: Entry[]): Buffer {
  const files: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const { name, text, says } of entries) {
    const bytes = Buffer.from(text);
    const packed = deflateRawSync(bytes);
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0); // the version that can unpack it
    about.writeUInt16LE(8, 4); // deflated
    about.writeUInt32LE(crc32(bytes), 10);
    about.writeUInt32LE(packed.length, 14);
    about.writeUInt32LE(says ?? bytes.length, 18);
    about.writeUInt16LE(Buffer.byteLength(name), 22);
    const where = Buffer.alloc(14);
    where.writeUInt32LE(at, 10);
    const file = Buffer.concat([Buffer.from('PK\x03\x04'), about, Buffer.from(name), packed]);
    files.push(file);
    list.push(Buffer.from('PK\x01\x02\x14\x00'), about, where, Buffer.from(name));
    at += file.length;
  }
  const size = list.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(entries.length, 4);
  end.writeUInt16LE(entries.length, 6);
  end.writeUInt32LE(size, 8);
  end.writeUInt32LE(at, 12);
  return Buffer.concat([...files, ...list, Buffer.from('PK\x05\x06'), end]);
}

/** `pages` are what stands in the body of each, by name. `contents` are the links in the book's own list. */
export function makeEpub(
  pages: Record<string, string>,
  { title = 'A Test', lang = 'en', contents = {} as Record<string, string>, more = [] as Entry[] } = {},
) {
  const names = Object.keys(pages);
  const links = Object.entries(contents).map(([name, to]) => `<li><a href="${to}">${name}</a></li>`);
  const items = names.map(
    (name, i) => `<item id="p${i}" href="${name}" media-type="application/xhtml+xml"/>`,
  );
  const page = (body: string) =>
    `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>x</title></head><body>${body}</body></html>`;
  const files: Entry[] = [
    { name: 'mimetype', text: 'application/epub+zip' },
    {
      name: 'META-INF/container.xml',
      text: '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="in/book.opf"/></rootfiles></container>',
    },
    {
      name: 'in/book.opf',
      text: `<package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${title}</dc:title><dc:creator>A Writer</dc:creator><dc:language>${lang}</dc:language></metadata><manifest>${items.join('')}<item id="nav" href="nav.xhtml" properties="nav"/></manifest><spine>${names.map((_, i) => `<itemref idref="p${i}"/>`).join('')}</spine></package>`,
    },
    { name: 'in/nav.xhtml', text: page(`<nav epub:type="toc"><ol>${links.join('')}</ol></nav>`) },
    ...names.map((name) => ({ name: `in/${name}`, text: page(pages[name] ?? '') })),
  ];
  return { name: 'book.epub', mimeType: 'application/epub+zip', buffer: makeZip([...files, ...more]) };
}
