import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Seen as Someone } from '../../../shared/guests.ts';
import type { Move } from '../../../shared/story.ts';
import { actor, move, type Speech, speak } from '../../stage/stage.ts';
import './asker.css';
import './guest.css';

/** Whoever the reader talks with. They walk in once, and lean with their own voice. */
export function Guest({
  story,
  guest,
  voice,
  gesture,
  onSaid,
}: {
  story: string;
  guest: Someone;
  /** What they say now. */
  voice?: { url: string; loud: string };
  /** A small move, whenever it changes. */
  gesture?: Move;
  onSaid: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const puppet = useRef<HTMLElement>(undefined);

  useEffect(() => {
    puppet.current = standing(story, guest);
    box.current?.append(puppet.current);
    move(puppet.current, 'left');
    return () => puppet.current?.remove();
  }, [story, guest]);

  useEffect(() => {
    if (gesture && puppet.current) move(puppet.current, gesture);
  }, [gesture]);

  useEffect(() => {
    if (!voice) return;
    const speech: Speech = speak(puppet.current, voice.url, voice.loud);
    let left = false;
    void speech.done.then(() => left || onSaid());
    return () => {
      left = true;
      speech.stop();
    };
  }, [voice]);

  return <div class="b-asker b-guest" ref={box} />;
}

const standing = (story: string, { id, picture, h }: Someone) => {
  const puppet = actor(story, { id, picture, x: 4, h, rod: true });
  puppet.style.bottom = '0';
  return puppet;
};

/** Everyone who can be met here, side by side. */
export function Guests({
  story,
  guests,
  nameOf,
  onChoose,
}: {
  story: string;
  guests: Someone[];
  nameOf: (guest: Someone) => string;
  onChoose: (guest: Someone) => void;
}) {
  return (
    <div class="b-guests">
      {guests.map((guest) => (
        <button key={guest.id} type="button" onClick={() => onChoose(guest)}>
          <Picture story={story} guest={guest} tallest={Math.max(...guests.map(({ h }) => h))} />
          <span>{nameOf(guest)}</span>
        </button>
      ))}
    </div>
  );
}

function Picture({ story, guest, tallest }: { story: string; guest: Someone; tallest: number }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const puppet = standing(story, guest);
    puppet.style.height = `${(guest.h / tallest) * 100}%`;
    box.current?.append(puppet);
    move(puppet, 'nod');
    return () => puppet.remove();
  }, [story, guest]);
  return <span class="stands" aria-hidden="true" ref={box} />;
}

/** What was said last: the reader's own words, small, and then the answer on paper, with its tip to whoever says it. */
export const Says = ({
  mine,
  mineIs,
  lang,
  children,
}: {
  mine?: string;
  /** Before the reader's words. */
  mineIs: string;
  lang: string;
  children?: ComponentChildren;
}) => (
  <div class="b-talked">
    {mine && (
      <p class="mine">
        <b>{mineIs}</b> {mine}
      </p>
    )}
    <p class="says" role="status" lang={lang}>
      {children}
    </p>
  </div>
);
