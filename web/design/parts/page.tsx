import type { Lang, Part, Stage, Story } from '../../../shared/story.ts';

type Props = { story: Story; part: number; lang: Lang; text: Part; art: Stage['art'] };

/** Stands in for the page of the read screen, which takes these and more. */
export const Page = ({ lang, text }: Props) => (
  <article class="b-page" lang={lang}>
    {text.text[lang].map((paragraph) => (
      <p key={paragraph}>{paragraph.replace(/\{([^|]+)\|[^}]+\}/g, '$1')}</p>
    ))}
    <p class="last">{text.last[lang]}</p>
  </article>
);
