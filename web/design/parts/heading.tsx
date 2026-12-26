import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import './heading.css';

/** Takes the focus when its screen opens, so that a screen reader starts here. A box to type in may take it over. */
export function Title({ children }: { children: ComponentChildren }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => h1.current?.focus({ preventScroll: true }), []);
  return (
    <h1 tabIndex={-1} ref={h1}>
      {children}
    </h1>
  );
}

type Props = {
  children: ComponentChildren;
  /** One line under it. Read out when it changes. */
  note?: string;
  /** A smaller choice, at the end of the line. */
  aside?: ComponentChildren;
};

/** What this screen is. */
export const Heading = ({ children, note, aside }: Props) => (
  <header class="b-heading" data-note={note !== undefined}>
    <div>
      <Title>{children}</Title>
      {aside}
    </div>
    {note !== undefined && <p role="status">{note}</p>}
  </header>
);
