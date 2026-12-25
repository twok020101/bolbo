import type { ComponentChildren } from 'preact';
import { Title } from './heading.tsx';
import './prompt.css';

/** What a screen for telling asks. */
export const Prompt = ({ children, sub }: { children: ComponentChildren; sub?: ComponentChildren }) => (
  <div class="b-prompt">
    <Title>{children}</Title>
    {sub && <p>{sub}</p>}
  </div>
);

/** The small line, or the smaller choices, under the voice button. */
export const Foot = ({ children, status }: { children?: ComponentChildren; status?: boolean }) => (
  <div class="b-below" role={status ? 'status' : undefined}>
    {children}
  </div>
);
