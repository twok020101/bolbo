import type { ComponentChildren } from 'preact';
import { Closer } from './top.tsx';
import './finished.css';

/** The finished video, edge to edge, and under it what may be done with it. On a laptop that is beside it. */
export const Finished = ({
  video,
  children,
  onClose,
}: {
  video: ComponentChildren;
  children: ComponentChildren;
  onClose: () => void;
}) => (
  <>
    <div class="b-finished">{video}</div>
    <Closer onVideo onClose={onClose} />
    <div class="b-under">{children}</div>
  </>
);

/** A line with a smaller choice beside it. */
export const Beside = ({ children }: { children: ComponentChildren }) => (
  <div class="b-beside">{children}</div>
);
