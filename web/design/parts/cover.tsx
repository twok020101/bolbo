import type { ComponentChildren } from 'preact';
import type { Book } from '../../../shared/book.ts';
import { useLang } from '../../session.ts';
import type { Lamp } from '../../stage/stage.ts';
import './cover.css';

/** One plain object from each book, drawn by us. `data-tint` is in the darker colour of the cloth. */
const drawn: Record<string, { lamp: Lamp; art: ComponentChildren }> = {
  'bade-bhai-sahab': {
    lamp: 'haldi',
    // The kite that they both run after.
    art: (
      <>
        <path d="M50 4 84 38 50 76 16 38Z" />
        <path data-tint d="M50 4 84 38H50ZM16 38H50V76Z" />
        <path data-line d="M50 4V76M16 38H84M50 76Q66 82 54 90" />
      </>
    ),
  },
  kabuliwala: {
    lamp: 'guava',
    // The bag, in which he says there is an elephant.
    art: (
      <>
        <path data-line d="M30 34Q50-14 70 34" />
        <path d="M22 34H78L88 88H12Z" />
        <path data-tint d="M19 52H81L83 64H17Z" />
        <path data-line d="M22 34H78L88 88H12Z" />
      </>
    ),
  },
  'shatranj-ke-khiladi': {
    lamp: 'parrot',
    art: (
      <>
        <path d="M38 38H62Q60 60 70 74H30Q40 60 38 38Z" />
        <circle cx="50" cy="20" r="15" />
        <path data-tint d="M32 34H68V43H32ZM22 74H78V88H22Z" />
      </>
    ),
  },
  'bade-bhai-sahab-original': {
    lamp: 'monsoon',
    // What the big one sits behind, all day.
    art: (
      <>
        <path data-tint d="M14 66H86V86H14Z" />
        <path d="M22 45H80V66H22Z" />
        <path data-tint d="M16 25H72V45H16Z" />
        <path d="M27 6H78V25H27Z" />
        <path data-line d="M28 66V86M66 45V66M30 25V45M64 6V25" />
      </>
    ),
  },
  alice: {
    lamp: 'haldi',
    // The White Rabbit's.
    art: (
      <>
        <circle data-line cx="50" cy="10" r="8" />
        <path data-tint d="M42 17H58V27H42Z" />
        <circle cx="50" cy="58" r="33" />
        <path data-line d="M50 40V58L62 66M50 31V31M77 58V58M50 85V85M23 58V58" />
      </>
    ),
  },
  'time-machine': {
    lamp: 'guava',
    art: (
      <>
        <path d="M28 12Q28 38 46 48 28 58 28 84H72Q72 58 54 48 72 38 72 12Z" />
        <path data-tint d="M33 80Q38 64 50 62 62 64 67 80ZM38 29H62Q58 38 50 42 42 38 38 29Z" />
        <path data-tint d="M20 5H80V14H20ZM20 82H80V91H20Z" />
      </>
    ),
  },
  'sherlock-holmes': {
    lamp: 'monsoon',
    art: (
      <>
        <path data-tint d="M60 66 68 58 90 80 82 88Z" />
        <circle cx="42" cy="40" r="31" />
        <path data-line d="M26 40Q26 25 42 24" />
      </>
    ),
  },
};

const LAMPS: Lamp[] = ['parrot', 'monsoon', 'haldi', 'guava'];

/** The same book always has the same one. */
function lampOf(id: string): Lamp {
  const sum = [...id].reduce((all, letter) => all + letter.charCodeAt(0), 0);
  return LAMPS[sum % LAMPS.length] ?? 'haldi';
}

/** Whether its title and its author are on the cover, because there is nothing else to draw on it. */
export const isPlain = ({ id }: Book): boolean => !drawn[id];

/** `bare` leaves the title out where it stands beside the cover. */
export function Cover({ book, bare }: { book: Book; bare?: boolean }) {
  const lang = useLang();
  const { lamp, art } = drawn[book.id] ?? { lamp: lampOf(book.id) };
  // Someone's own book keeps the language of its letters.
  const own = art ? undefined : book.lang;
  return (
    <span
      class="b-cover"
      data-plain={!art}
      data-bare={bare}
      style={`--lamp:var(--lamp-${lamp});--edge:var(--lamp-${lamp}-edge)`}
    >
      {art && (
        <svg viewBox="0 0 100 94" aria-hidden="true">
          {art}
        </svg>
      )}
      {!(art && bare) && (
        <span class="plate" lang={own} aria-hidden={bare}>
          <b>{book.title[lang]}</b>
          {!art && book.author[lang] && <span>{book.author[lang]}</span>}
        </span>
      )}
    </span>
  );
}
