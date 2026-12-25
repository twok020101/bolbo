import type { ComponentChildren } from 'preact';
import type { Film } from '../../../shared/telling.ts';
import { Heading } from './heading.tsx';
import './post.css';
import { Closer } from './top.tsx';
import { Video } from './video.tsx';

type Props = {
  film: Film;
  label: string;
  title: string;
  /** A smaller choice, beside the title. */
  aside: ComponentChildren;
  /** What may be done with it. Neither choice is marked. */
  children: ComponentChildren;
  onClose: () => void;
};

/** One's own video, edge to edge, and under it who may see it. */
export const Post = ({ film, label, title, aside, children, onClose }: Props) => (
  <section class="b-screen b-post">
    <Closer onClose={onClose} />
    <Video film={film} label={label} />
    <div class="under">
      <Heading aside={aside}>{title}</Heading>
      {children}
    </div>
  </section>
);
