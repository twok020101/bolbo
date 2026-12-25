import type { ComponentChildren } from 'preact';
import './slip.css';

/** A sheet of paper that lies over part of the page. A tap on the page takes it away. */
export const PaperSlip = ({
  at,
  label,
  children,
}: {
  at: 'top' | 'bottom';
  label: string;
  children: ComponentChildren;
}) => (
  <aside class="b-paper" data-at={at} aria-label={label}>
    {children}
  </aside>
);

/** Choices of which one is on. */
export function Choices<T extends string | number>({
  label,
  options,
  now,
  onChoose,
}: {
  label: string;
  options: { is: T; name: string; lang?: string; text?: ComponentChildren }[];
  now: T;
  onChoose: (is: T) => void;
}) {
  return (
    <fieldset class="b-choices">
      <legend>{label}</legend>
      <div>
        {options.map(({ is, name, lang, text }) => (
          <button
            key={is}
            type="button"
            lang={lang}
            aria-label={text ? name : undefined}
            aria-pressed={is === now}
            onClick={() => onChoose(is)}
          >
            {text ?? name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
