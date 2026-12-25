import type { ComponentChildren, Ref } from 'preact';
import type { Lang } from '../../../shared/story.ts';
import './buttons.css';

type Props = { children: ComponentChildren; onClick: () => void; lang?: Lang };

/** Paper with an ink edge. Two equal choices go in a `Pair`, and neither is marked. `submit` sends its form. */
export const Button = ({
  children,
  submit,
  ...rest
}: Omit<Props, 'onClick'> & { disabled?: boolean } & (
    | { submit: true; onClick?: never }
    | { submit?: false; onClick: () => void }
  )) => (
  <button type={submit ? 'submit' : 'button'} class="b-btn" {...rest}>
    {children}
  </button>
);

export const Pair = ({ children }: { children: ComponentChildren }) => <div class="b-pair">{children}</div>;

/** The way out, or a smaller choice. */
export const TextButton = ({ children, ...rest }: Props) => (
  <button type="button" class="b-text" {...rest}>
    {children}
  </button>
);

/** Smaller choices at the foot of a page. */
export const Quiet = ({ children }: { children: ComponentChildren }) => <div class="b-quiet">{children}</div>;

/** The one thing to do next. One on a screen. `down` hangs it under a video instead of closing a page. */
export const Flap = ({
  children,
  down,
  flapRef,
  ...rest
}: Props & { down?: boolean; flapRef?: Ref<HTMLButtonElement> }) => (
  <button type="button" class="b-flap" data-fold={down && 'down'} ref={flapRef} {...rest}>
    {children}
  </button>
);
