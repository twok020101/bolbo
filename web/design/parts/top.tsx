import { go, type Route } from '../../route.ts';
import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import './top.css';

const places = ['read', 'watch', 'me'] as const;
type Place = (typeof places)[number];

/** The three places, with the one you are in underlined. `onInk` is for over a video. */
export function Places({ now, reading, onInk }: { now?: Place; reading: Route; onInk?: boolean }) {
  const { places: names } = words[useLang()];
  return (
    <nav class="b-top" data-on={onInk && 'ink'}>
      {places.map((place) => (
        <button
          key={place}
          type="button"
          aria-current={place === now ? 'page' : undefined}
          onClick={() => place !== now && go(place === 'read' ? reading : { at: place })}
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
