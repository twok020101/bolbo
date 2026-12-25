import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import './prompt.css';

/** What a screen for telling asks. It takes the focus, so that a screen reader starts here. */
export function Prompt({ children, sub }: { children: ComponentChildren; sub?: ComponentChildren }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div class="b-prompt">
      <h1 tabIndex={-1} ref={heading}>
        {children}
      </h1>
      {sub && <p>{sub}</p>}
    </div>
  );
}

/** The small line, or the smaller choices, under the voice button. */
export const Foot = ({ children, status }: { children?: ComponentChildren; status?: boolean }) => (
  <div class="b-foot" role={status ? 'status' : undefined}>
    {children}
  </div>
);
