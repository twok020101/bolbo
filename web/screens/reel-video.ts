import { useEffect, useRef, useState } from 'preact/hooks';
import type { Subtitles, Telling } from '../../shared/telling.ts';
import { api } from '../api.ts';
import type { Place } from '../design/parts/reels.tsx';
import { type Lamp, mount, type Player } from '../stage/stage.ts';

type Video = {
  telling: Telling;
  /** Shown instead of the teller's own words. */
  subtitles?: Subtitles;
  place: Place;
  quiet: boolean;
  /** They are doing something under it. It gets ready, but starts only when they are done. */
  held: { current: boolean };
  lamp: Lamp;
  label: string;
  onPlay: () => void;
  onEnd: () => void;
  /** They paused it, or put their phone away. */
  onStop?: () => void;
  /** It stops being the one they watch, after this many seconds of it. */
  onLeft: (secs: number) => void;
};

/** Puts the puppets on the cloth. They play while the reel is on screen, and wait at the start next to it. */
export function useReelVideo(
  cloth: { current: HTMLElement | null },
  { telling, subtitles, place, quiet, held, onPlay, onEnd, onStop, onLeft, ...look }: Video,
) {
  const player = useRef<Player>(undefined);
  /**
   * The puppets walk on in the first reel. In every other one, someone is there before the reel is, and also when the
   * phone wants a tap first, as after opening a shared link.
   */
  const [posed, setPosed] = useState(place !== 'opening');
  const on = useRef({ onPlay, onEnd, onStop, onLeft });
  on.current = { onPlay, onEnd, onStop, onLeft };

  useEffect(() => {
    if (!cloth.current) return;
    const voice = posed && telling.audio.voice !== 'none' ? voiceAhead(telling) : undefined;
    const film = [{ ...telling, audio: voice?.audio ?? telling.audio }];
    const playing = mount(cloth.current, film, {
      ...look,
      posed,
      onPlay: () => on.current.onPlay(),
      onEnd: () => on.current.onEnd(),
      onStop: () => on.current.onStop?.(),
      onRefused: () => setPosed(true),
    });
    player.current = playing;
    return () => {
      playing.destroy();
      voice?.drop();
    };
  }, [telling, posed]);

  useEffect(() => player.current?.setSubtitles(subtitles), [subtitles, telling, posed]);

  // Not `place` itself: when the first reel lands, a video that they have paused by then stays paused.
  const plays = (place === 'opening' || place === 'on') && !quiet;
  useEffect(() => {
    const here = player.current;
    if (!plays || !here) return;
    if (!held.current) here.play();
    const leave = () => on.current.onLeft(here.t);
    // A phone may never come back to a page that it has hidden.
    const onHide = () => document.hidden && leave();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      leave();
      here.pause();
    };
  }, [plays, telling, posed]);

  useEffect(() => {
    if (place !== 'near') return;
    player.current?.seek(0);
    setPosed(true);
  }, [place]);

  return player;
}

/** Fetches a voice before its reel arrives, so that it starts at once. Until it is here, it comes from the server. */
function voiceAhead({ audio }: Telling) {
  const left = new AbortController();
  let copy: string | undefined;
  api.voiceFile(audio.url, left.signal).then(
    (file) => {
      copy = URL.createObjectURL(file);
    },
    () => undefined, // They swiped on, or the connection is bad. Then the stage asks the server itself.
  );
  return {
    audio: {
      ...audio,
      // The stage looks here when the voice starts, which may be before or after the copy came.
      get url() {
        return copy ?? audio.url;
      },
    },
    drop() {
      left.abort();
      if (copy) URL.revokeObjectURL(copy);
    },
  };
}
