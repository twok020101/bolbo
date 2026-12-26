import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import './laptop.css';

/** The feed. On a laptop the reels keep the left, and the page lies open on the right. */
export const Laptop = ({ children, page }: { children: ComponentChildren; page?: ComponentChildren }) => (
  <div class="b-wide">
    <div class="left">{children}</div>
    {page}
  </div>
);

/** `from` is where the page lies open. A new `key` opens it there again. `foot` is its fold, which never scrolls away. */
export const OpenPage = ({
  from,
  focus,
  foot,
  children,
}: {
  from: 'start' | 'end';
  /** They opened it to read, so the keys turn to it. */
  focus?: boolean;
  foot?: ComponentChildren;
  children?: ComponentChildren;
}) => {
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) page.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div class="right">
      <div class="open" data-from={from} tabIndex={-1} ref={page}>
        <div>{children}</div>
      </div>
      {foot}
    </div>
  );
};
