import { useEffect, useRef } from 'preact/hooks';
import type { StoryFilm } from '../../../shared/api.ts';
import type { Book } from '../../../shared/book.ts';
import type { Telling } from '../../../shared/telling.ts';
import { tellerName } from '../../names.ts';
import { useLang } from '../../session.ts';
import { type Lamp, lineUp } from '../../stage/stage.ts';
import { words } from '../../words.ts';
import { lampOf } from './cover.tsx';
import './films.css';

type LineUpProps = { film: Pick<Telling, 'story' | 'part' | 'look'>[]; lamp: Lamp; bows?: boolean };

/** Everyone who is in a film. They come once this can be seen. */
export function LineUp({ film, lamp, bows }: LineUpProps) {
  const cloth = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const here = cloth.current;
    if (!here) return;
    let away: (() => void) | undefined;
    const seen = new IntersectionObserver(([it]) => {
      if (!it?.isIntersecting) return;
      seen.disconnect();
      away = lineUp(here, film, { lamp, bows });
    });
    seen.observe(here);
    return () => {
      seen.disconnect();
      away?.();
    };
  }, []);
  return (
    <div class="b-lineup">
      <div ref={cloth} class="b-stage" data-lamp={lamp} />
    </div>
  );
}

/** Films side by side, to pull through with a finger. */
export function Films({ films, bookOf, onOpen }: FilmsProps) {
  const lang = useLang();
  const { film: say, watch } = words[lang];
  return (
    <ul class="b-films">
      {!films && [1, 2, 3].map((n) => <li key={n} class="coming" aria-hidden="true" />)}
      {films?.map((film) => {
        const { teller, story, parts } = film;
        const book = bookOf(story);
        if (!book) return null;
        return (
          <li key={`${teller.id}/${story}`}>
            <button type="button" onClick={() => onOpen(film)}>
              <LineUp film={parts.map((part) => ({ story, part }))} lamp={lampOf(book)} />
              <span class="lbl">
                <b>{book.title[lang]}</b>
                <span>{tellerName(teller, lang)}</span>
                {teller.ai && <small>{watch.ai}</small>}
                <small>{say.parts(parts.length)}</small>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type FilmsProps = {
  /** Missing while they are on their way. Their place is kept. */
  films: StoryFilm[] | undefined;
  bookOf: (id: string) => Book | undefined;
  onOpen: (film: StoryFilm) => void;
};
