import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { loadStage } from '../../stage/files.ts';
import { actor, move } from '../../stage/stage.ts';
import './asker.css';

/** Someone from the story, who puts a question to the reader: the one who hears the answer in the last scene. */
export function Asker({
  story,
  part,
  children,
}: {
  story: string;
  part: number;
  children?: ComponentChildren;
}) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let wag: ReturnType<typeof setTimeout> | undefined;
    let puppet: HTMLElement | undefined;
    let left = false;
    loadStage(story, part).then(({ answer: [who] }) => {
      if (left || !who) return;
      puppet = actor(story, who);
      puppet.style.bottom = '0';
      box.current?.prepend(puppet);
      move(puppet, 'left');
      wag = setTimeout(() => puppet && move(puppet, 'wag'), 1000);
    });
    return () => {
      left = true;
      clearTimeout(wag);
      puppet?.remove();
    };
  }, [story, part]);

  return (
    <div class="b-asker" ref={box}>
      {children}
    </div>
  );
}
