import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * For a box to type in. An iPhone brings its keyboard only when the box takes the focus while a tap is being handled.
 * So the box takes it as soon as it is on the page, before anything is painted, and only when a tap put it there
 * (`tapped`). Without one it would look ready while no keyboard comes, so then it waits, and says in its own empty space
 * that it wants a tap.
 */
export function useKeyboard<Box extends HTMLElement>(tapped: boolean) {
  const box = useRef<Box>(null);
  useLayoutEffect(() => {
    if (tapped) box.current?.focus();
  }, []);
  return box;
}
