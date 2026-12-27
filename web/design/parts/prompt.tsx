import type { ComponentChildren } from 'preact';
import type { Mark } from '../../book/kept.ts';
import { Title } from './heading.tsx';
import './prompt.css';

/** What a screen for telling asks. */
export const Prompt = ({ children, sub }: { children: ComponentChildren; sub?: ComponentChildren }) => (
  <div class="b-prompt">
    <Title>{children}</Title>
    {sub && <p>{sub}</p>}
  </div>
);

/** All that is asked. On a laptop it stands beside what listens, and on a phone above it. */
export const Ask = ({ children }: { children: ComponentChildren }) => <div class="b-ask">{children}</div>;

/** More than this would be reading, not telling. */
const MOST = 3;

/** What they marked while they read, a line of each. */
export const Reminders = ({ marks }: { marks: Mark[] }) =>
  marks.length > 0 ? (
    <ul class="b-reminders">
      {marks.slice(0, MOST).map(({ lang, at, t }) => (
        <li key={`${lang} ${at}`} lang={lang}>
          {t}
        </li>
      ))}
    </ul>
  ) : null;

type FootProps = {
  children?: ComponentChildren;
  status?: boolean;
  /** Can't be seen or reached, and keeps its place, so that the voice button doesn't move under a finger. */
  gone?: boolean;
};

/** The small line, or the smaller choices, under the voice button. */
export const Foot = ({ children, status, gone }: FootProps) => (
  <div class="b-below" role={status ? 'status' : undefined} data-gone={gone}>
    {children}
  </div>
);
