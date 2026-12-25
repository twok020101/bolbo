import { go } from '../../route.ts';
import { useLang, useReading } from '../../session.ts';
import { unlock } from '../../stage/stage.ts';
import { words } from '../../words.ts';
import './top.css';

const places = ['read', 'watch', 'me'] as const;
type Place = (typeof places)[number];

/** The three places, with the one you are in underlined. `onInk` is for over a video. */
export function Places({ now, onInk }: { now?: Place; onInk?: boolean }) {
  const { places: names } = words[useLang()];
  const reading = useReading();
  const open = (place: Place) => {
    if (place === now) return;
    // A phone lets a video start its sound only after a tap, and this is the last one before the feed.
    if (place === 'watch') unlock();
    go(place === 'read' ? reading : { at: place });
  };
  return (
    <nav class="b-top" data-on={onInk && 'ink'}>
      {places.map((place) => (
        <button
          key={place}
          type="button"
          aria-current={place === now ? 'page' : undefined}
          onClick={() => open(place)}
        >
          {names[place]}
        </button>
      ))}
    </nav>
  );
}

/** While someone is telling or answering, there is only the way out. */
export function Closer({
  label,
  onVideo,
  onClose,
}: {
  label?: string;
  onVideo?: boolean;
  onClose: () => void;
}) {
  return (
    <div class="b-top" data-on={onVideo && 'video'}>
      {label && <span class="label">{label}</span>}
      <button type="button" class="close" onClick={onClose}>
        {words[useLang()].close}
      </button>
    </div>
  );
}
