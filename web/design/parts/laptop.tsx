import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './laptop.css';

/** The same width as in laptop.css and reel.css. */
const wide = matchMedia('(min-width: 900px)');

export function useWide(): boolean {
  const [is, setIs] = useState(wide.matches);
  useEffect(() => {
    const look = () => setIs(wide.matches);
    wide.addEventListener('change', look);
    return () => wide.removeEventListener('change', look);
  }, []);
  return is;
}

/** The feed. On a laptop the reels keep the left, and the page lies open on the right. */
export const Laptop = ({ children, page }: { children: ComponentChildren; page?: ComponentChildren }) => (
  <div class="b-wide">
    <div class="left">{children}</div>
    {page}
  </div>
);

/** `from` is where the page lies open. A new `key` opens it there again. */
export const OpenPage = ({ from, children }: { from: 'start' | 'end'; children?: ComponentChildren }) => (
  <div class="right" data-from={from}>
    <div>{children}</div>
  </div>
);
