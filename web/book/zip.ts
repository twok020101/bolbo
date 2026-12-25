import { LIMITS, refuse } from './refuse.ts';

/** Reads single files out of a zip, with the browser's own unpacker. */

/** Undefined when there is no such file. */
export type Zip = { has(name: string): boolean; text(name: string): Promise<string | undefined> };

type Entry = { locked: boolean; method: number; packed: number; at: number };

/** The signatures that these parts of a zip begin with. */
const ENTRY = 0x02014b50;
const END = 0x06054b50;
/** The end of a zip, with the longest comment it may have. */
const TAIL = 22 + 65_535;
/** The two ways that an EPUB may pack a file. */
const STORED = 0;
const DEFLATED = 8;

export async function openZip(file: Blob): Promise<Zip> {
  if (file.size > LIMITS.file) refuse('too-big');
  const entries = await readList(file);
  let left = LIMITS.unpackedInAll;

  async function unpack({ locked, method, packed, at }: Entry): Promise<Blob> {
    if (locked) refuse('locked');
    if (method !== STORED && method !== DEFLATED) refuse('broken');
    const head = await view(file, at, at + 30);
    const from = at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const bytes = file.slice(from, from + packed).stream();
    const reader = (
      method === DEFLATED ? bytes.pipeThrough(new DecompressionStream('deflate-raw')) : bytes
    ).getReader();
    const parts: BlobPart[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return new Blob(parts);
      // Counts what really comes out. What the zip says about it may be a lie.
      size += value.length;
      left -= value.length;
      if (size > LIMITS.unpacked || left < 0) {
        reader.cancel().catch(() => undefined);
        refuse('too-big');
      }
      parts.push(value);
    }
  }

  return {
    has: (name) => entries.has(name),
    text: async (name) => {
      const entry = entries.get(name);
      return entry && (await unpack(entry)).text();
    },
  };
}

const view = async (file: Blob, from: number, to: number) =>
  new DataView(await file.slice(from, to).arrayBuffer());

/** The list of files is at the end of a zip, and what points at the list is the very last thing. */
async function readList(file: Blob): Promise<Map<string, Entry>> {
  const tail = await view(file, Math.max(0, file.size - TAIL), file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) refuse('not-epub');
  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const from = tail.getUint32(end + 16, true);
  if (count > LIMITS.files) refuse('too-big');
  if (from + size > file.size) refuse('broken');

  const list = await view(file, from, from + size);
  const entries = new Map<string, Entry>();
  for (let i = 0, p = 0; i < count; i++) {
    if (p + 46 > size || list.getUint32(p, true) !== ENTRY) refuse('broken');
    const nameLength = list.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(list.buffer, p + 46, nameLength));
    entries.set(name, {
      locked: (list.getUint16(p + 8, true) & 1) === 1,
      method: list.getUint16(p + 10, true),
      packed: list.getUint32(p + 20, true),
      at: list.getUint32(p + 42, true),
    });
    p += 46 + nameLength + list.getUint16(p + 30, true) + list.getUint16(p + 32, true);
  }
  return entries;
}
