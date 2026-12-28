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
  'jungle-book': {
    lamp: 'parrot',
    // The wolf's.
    art: (
      <>
        <path data-tint d="M50 44Q68 44 76 64 82 84 64 86 56 87 50 83 44 87 36 86 18 84 24 64 32 44 50 44Z" />
        <ellipse cx="19" cy="41" rx="10" ry="14" transform="rotate(-24 19 41)" />
        <ellipse cx="38" cy="20" rx="10" ry="15" transform="rotate(-8 38 20)" />
        <ellipse cx="62" cy="20" rx="10" ry="15" transform="rotate(8 62 20)" />
        <ellipse cx="81" cy="41" rx="10" ry="14" transform="rotate(24 81 41)" />
      </>
    ),
  },
  'hungry-stones': {
    lamp: 'haldi',
    // From the Kingdom of Cards.
    art: (
      <>
        <path data-tint d="M40 12 84 22 70 88 28 79Z" />
        <path d="M18 6H66V84H18Z" />
        <path
          data-tint
          d="M42 26Q58 40 58 50 58 60 48 59 46 59 45 57L48 68H36L39 57Q38 59 36 59 26 60 26 50 26 40 42 26Z"
        />
      </>
    ),
  },
  'indian-fairy-tales': {
    lamp: 'guava',
    // Whoever has this parrot has the magician's life.
    art: (
      <>
        <circle data-line cx="50" cy="9" r="6" />
        <path d="M16 80V48Q16 16 50 16 84 16 84 48V80Z" />
        <path data-line d="M30 24V80M70 24V80" />
        <path data-line d="M34 66H66" />
        <path data-tint d="M58 31Q67 33 66 45L59 42Q62 60 50 66L38 78 40 60Q36 32 58 31Z" />
        <path data-tint d="M10 78H90V90H10Z" />
      </>
    ),
  },
  'do-bailon-ki-katha': {
    lamp: 'monsoon',
    // From the neck of one of the two bullocks.
    art: (
      <>
        <path data-line d="M16 14Q50 34 84 14" />
        <path data-tint d="M43 20H57V34H43Z" />
        <path d="M30 34H70Q70 60 82 74H18Q30 60 30 34Z" />
        <path data-tint d="M27 54H73L82 74H18Z" />
        <circle cx="50" cy="82" r="8" />
      </>
    ),
  },
  nasha: {
    lamp: 'guava',
    // He could light it himself, but a prince doesn't.
    art: (
      <>
        <path data-line d="M28 34Q28 7 50 7 72 7 72 34V72M28 34V72" />
        <path data-tint d="M39 20H61L64 31H36Z" />
        <path d="M37 31H63Q76 52 63 71H37Q24 52 37 31Z" />
        <path data-tint d="M50 37Q61 51 58 60 56 67 50 67 44 67 42 60 39 51 50 37Z" />
        <path data-tint d="M26 71H74L81 90H19Z" />
      </>
    ),
  },
  'poos-ki-raat': {
    lamp: 'haldi',
    // The leaves that he burns to get warm.
    art: (
      <>
        <path d="M50 4Q54 20 68 32 82 46 74 62 68 74 50 74 32 74 26 62 20 48 34 36 36 46 42 46 40 24 50 4Z" />
        <path data-tint d="M51 38Q60 50 62 58 62 70 50 70 38 70 39 58 46 54 51 38Z" />
        <path data-tint d="M14 72 84 82V92L14 82ZM86 72 16 82V92L86 82Z" />
      </>
    ),
  },
};

const LAMPS: Lamp[] = ['parrot', 'monsoon', 'haldi', 'guava'];

/** The same book always has the same one. */
function anyLamp(id: string): Lamp {
  const sum = [...id].reduce((all, letter) => all + letter.charCodeAt(0), 0);
  return LAMPS[sum % LAMPS.length] ?? 'haldi';
}

/** The colour of a book's cover. */
export const lampOf = ({ id }: Book): Lamp => drawn[id]?.lamp ?? anyLamp(id);

/** Whether its title and its author are on the cover, because there is nothing else to draw on it. */
export const isPlain = ({ id }: Book): boolean => !drawn[id];

/** `bare` leaves the title out where it stands beside the cover. */
export function Cover({ book, bare }: { book: Book; bare?: boolean }) {
  const lang = useLang();
  const lamp = lampOf(book);
  const art = drawn[book.id]?.art;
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
