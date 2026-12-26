import { go } from '../../route.ts';
import { useLang } from '../../session.ts';
import { unlock } from '../../stage/stage.ts';
import { words } from '../../words.ts';
import { OtherLang } from './lang.tsx';
import { Mark } from './mark.tsx';
import './top.css';
import { useWide } from './wide.ts';

const places = ['books', 'watch', 'me'] as const;
type Place = (typeof places)[number];

/**
 * The three places, with the one you are in underlined. `onInk` is for over a video. On a laptop the name stands before
 * them, the other language at the end, and a screen that belongs to a place underlines it too: `inside`.
 */
export function Places({ now, inside, onInk }: { now?: Place; inside?: Place; onInk?: boolean }) {
  const wide = useWide();
  const { places: names } = words[useLang()];
  const open = (place: Place) => {
    if (place === now) return;
    // A phone lets a video start its sound only after a tap, and this is the last one before the feed.
    if (place === 'watch') unlock();
    go({ at: place });
  };
  return (
    <nav class="b-top" data-on={onInk && !wide && 'ink'}>
      {wide && <Mark talking={false} />}
      {places.map((place) => (
        <button
          key={place}
          type="button"
          aria-current={place === now ? 'page' : wide && place === inside ? 'true' : undefined}
          onClick={() => open(place)}
        >
          {names[place]}
        </button>
      ))}
      {wide && (
        <span class="end">
          <OtherLang />
        </span>
      )}
    </nav>
  );
}

/** While someone is telling or answering, there is only the way out. */
export const Closer = ({ onVideo, onClose }: { onVideo?: boolean; onClose: () => void }) => (
  <div class="b-top" data-on={onVideo && 'video'}>
    {useWide() && <Mark talking={false} />}
    <button type="button" class="close" onClick={onClose}>
      {words[useLang()].close}
    </button>
  </div>
);
