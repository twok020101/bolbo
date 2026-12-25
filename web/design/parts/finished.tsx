import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Closer } from './top.tsx';
import './finished.css';

/** The finished video, edge to edge, and under it what may be done with it. */
export const Finished = ({
  stage,
  children,
  onClose,
}: {
  stage: Ref<HTMLDivElement>;
  children: ComponentChildren;
  onClose: () => void;
}) => (
  <>
    <div class="b-finished">
      <div ref={stage} />
    </div>
    <Closer onVideo onClose={onClose} />
    <div class="b-under">{children}</div>
  </>
);

/** A line with a smaller choice beside it. */
export const Beside = ({ children }: { children: ComponentChildren }) => (
  <div class="b-beside">{children}</div>
);

/** What the choices are about. It takes the focus, so that a screen reader starts here. */
export function Heading({ children }: { children: ComponentChildren }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <h1 tabIndex={-1} ref={heading}>
      {children}
    </h1>
  );
}
