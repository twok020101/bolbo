import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { loadStage, pictureOf } from '../../stage/files.ts';
import { still } from '../../stage/motion.ts';
import type { Voice } from './flight.ts';
import './voice.css';

type Props = {
  children: ComponentChildren;
  onClick: () => void;
  disabled?: boolean;
  /** Its place stays empty. */
  away?: boolean;
  /** It swells with this voice, on a screen without a kite. */
  voice?: Voice;
  /** A picture beside it. */
  hint?: ComponentChildren;
};

/** The one round button: something to talk into. */
export function VoiceButton({ children, onClick, disabled, away, voice, hint }: Props) {
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!voice || still()) return;
    let frame = requestAnimationFrame(function swell() {
      if (button.current) button.current.style.scale = (1 + voice.level() * 0.14).toFixed(3);
      frame = requestAnimationFrame(swell);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (button.current) button.current.style.scale = '';
    };
  }, [voice]);

  return (
    <div class="b-spot" data-away={away}>
      <button type="button" class="b-voice" ref={button} disabled={disabled} onClick={onClick}>
        {children}
      </button>
      {hint}
    </div>
  );
}

/** One thing from the story, for someone who has stopped talking. `gone`: the voice is back. Not every part has one. */
export function Hint({ story, part, gone }: { story: string; part: number; gone: boolean }) {
  const [picture, setPicture] = useState('');
  useEffect(() => {
    let left = false;
    loadStage(story, part).then(({ hint }) => left || setPicture(pictureOf(story, hint)));
    return () => {
      left = true;
    };
  }, [story, part]);
  if (!picture) return null;
  return (
    <div class="b-hint" data-gone={gone} aria-hidden="true">
      <img alt="" src={picture} />
    </div>
  );
}
