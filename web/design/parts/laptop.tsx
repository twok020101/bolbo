import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './laptop.css';

/** The same as in laptop.css and reel.css. A large phone on its side is wide too, but not high. */
const wide = matchMedia('(min-width: 900px) and (min-height: 500px)');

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
