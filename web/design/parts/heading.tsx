import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import './heading.css';

type Props = {
  children: ComponentChildren;
  /** One line under it. Read out when it changes. */
  note?: string;
  /** A smaller choice, at the end of the line. */
  aside?: ComponentChildren;
};

/** What this screen is. Takes the focus when the screen opens, so a screen reader starts here. */
export function Heading({ children, note, aside }: Props) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => h1.current?.focus({ preventScroll: true }), []);
  return (
    <header class="b-heading" data-note={note !== undefined}>
      <div>
        <h1 tabIndex={-1} ref={h1}>
          {children}
        </h1>
        {aside}
      </div>
      {note !== undefined && <p role="status">{note}</p>}
    </header>
  );
}
