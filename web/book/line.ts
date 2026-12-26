import type { Block } from '../../shared/book.ts';

/** A stretch of clean text while a page is read, and what is marked in it. */
export type Line = {
  t: string;
  em: NonNullable<Block['em']>;
  /** Short links that may turn out to be the mark of a footnote, such as [1]. */
  links: { from: number; to: number; target: string }[];
};

export const newLine = (t = ''): Line => ({ t, em: [], links: [] });

/** Adds text as it stands in the file, with one space for any run of spaces and line ends. */
export function add(line: Line, raw: string, { italic = false, target = '' } = {}): void {
  let bit = tidy(raw);
  if (!line.t || line.t.endsWith(' ')) bit = bit.trimStart();
  const from = line.t.length + bit.length - bit.trimStart().length;
  const to = line.t.length + bit.trimEnd().length;
  line.t += bit;
  if (to <= from) return;
  if (target) line.links.push({ from, to, target });
  if (!italic) return;
  const last = line.em.at(-1);
  if (last?.[1] === from) last[1] = to;
  else line.em.push([from, to]);
}

export function join(a: Line, between: string, b: Line): Line {
  const by = a.t.length + between.length;
  return {
    t: a.t + between + b.t,
    em: [...a.em, ...b.em.map(([from, to]): [number, number] => [from + by, to + by])],
    links: [...a.links, ...b.links.map((link) => ({ ...link, from: link.from + by, to: link.to + by }))],
  };
}

/** A letter and its sign can stand in two tags, <b>e</b> and then the accent. In a whole line they are one letter. */
export function whole({ t, em, links }: Line): Line {
  if (t === t.normalize('NFC')) return { t, em, links };
  /** For each place in `t`, where it is once the signs before it have joined their letters. */
  const places: number[] = [];
  let length = 0;
  for (const [letter] of t.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    for (let i = 0; i < letter.length; i++)
      places.push(length + (i && letter.slice(0, i).normalize('NFC').length));
    length += letter.normalize('NFC').length;
  }
  const moved = (at: number) => places[at] ?? length;
  return {
    t: t.normalize('NFC'),
    em: em.map(([from, to]): [number, number] => [moved(from), moved(to)]).filter(([from, to]) => from < to),
    links: links.map((link) => ({ ...link, from: moved(link.from), to: moved(link.to) })),
  };
}

/** Takes out the letters `from` to `to`, and the space that would be left over. */
export function cut({ t, em, links }: Line, from: number, to: number): Line {
  const after = t.slice(to);
  const start = t[from - 1] === ' ' && /^(?:[\s\p{P}]|$)/u.test(after) ? from - 1 : from;
  const end = start === 0 ? t.length - after.trimStart().length : to;
  const moved = (at: number) => (at <= start ? at : Math.max(start, at - (end - start)));
  return {
    t: t.slice(0, start) + t.slice(end),
    em: em.map(([a, b]): [number, number] => [moved(a), moved(b)]).filter(([a, b]) => a < b),
    links: links
      .filter((link) => link.from !== from)
      .map((link) => ({ ...link, from: moved(link.from), to: moved(link.to) })),
  };
}

/** Slips of the typist that are wrong in every word, in Hindi and in the languages that share its letters. */
const SLIPS: [RegExp, string][] = [
  // Two signs for one sound: करूंँ, बूॅद.
  [/\u0902\u0901|\u0901\u0902/g, '\u0901'],
  [/(?<=[इईउऊ\u093f-\u0944\u0947\u0948])\u0945/g, '\u0901'],
  // गाङियाँ for गाड़ियाँ: this letter never has a vowel.
  [/(?<=\p{L}\p{M}*)ङ(?!\u094d)/gu, 'ड\u093c'],
  // A dot under a letter that never has one.
  [/(?<![कखगजझडढफनयरळ])\u093c/g, ''],
  // A line drawn for a full stop, and the spaces around one.
  [/(?<=[\u0900-\u097f]) *\|+/g, '।'],
  [/(?<=[\u0900-\u097f]) +(?=[।,;?!])/g, ''],
  [/(?<=[\u0900-\u097f][।,;?!])(?=[\u0904-\u0939])/g, ' '],
];

/** Signs that an old Windows program wrote where Unicode has none: it\x92s. */
const OLD_SIGNS: Record<string, string> = {
  '\x85': '…',
  '\x91': '‘',
  '\x92': '’',
  '\x93': '“',
  '\x94': '”',
  '\x96': '–',
  '\x97': '—',
};

/** Text as it should have been written: one space for any run of spaces and line ends, and nothing that can't be seen. */
export function tidy(raw: string): string {
  let text = raw
    .normalize('NFC')
    .replace(/(?!\s)\p{Cc}/gu, (code) => OLD_SIGNS[code] ?? '')
    // Marks for the printer that nobody sees, and joiners that have no letters to join.
    .replace(/[\u00ad\u200b\u200e\u200f\u2060\ufeff]/g, '')
    .replace(/(?<![\p{L}\p{M}])[\u200c\u200d]+|[\u200c\u200d]+(?![\p{L}\p{M}])/gu, '')
    .replace(/\s+/g, ' ')
    // As a typewriter wrote them.
    .replace(/--+|––+/g, '—')
    .replace(/\.(?: \.){2,}/g, '…');
  if (/[\u0900-\u097f]/.test(text)) for (const [slip, right] of SLIPS) text = text.replace(slip, right);
  return text;
}
