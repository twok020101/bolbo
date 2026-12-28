import type { ComponentChildren } from 'preact';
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
  foot,
  children,
}: {
  from: 'start' | 'end';
  foot?: ComponentChildren;
  children?: ComponentChildren;
}) => (
  <div class="right">
    <div class="open" data-from={from} tabIndex={-1}>
      <div>{children}</div>
    </div>
    {foot}
  </div>
);
