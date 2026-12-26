import { useState } from 'preact/hooks';
import type { Film } from '../../../shared/telling.ts';
import { newestAnswerAt } from '../../film.ts';
import { useLang } from '../../session.ts';
import { titleOf, useCue } from '../../stories.ts';
import { Flap } from './buttons.tsx';
import './finished.css';
import './family.css';
import { Video } from './video.tsx';

type FilmProps = {
  film: Film;
  /** Begins with the newest answer. Those before it already hang on the string. */
  newest?: boolean;
};

/** One question, everyone's answer, one string. When the film is over, the plate shows the question again. */
function FamilyFilm({ film, newest }: FilmProps) {
  const lang = useLang();
  const [over, setOver] = useState(false);
  const { story = '', part = 1 } = film[0] ?? {};
  const question = useCue(story, part)?.question[lang];
  return (
    <div class="b-family" data-over={over || undefined}>
      <Video
        film={film}
        from={newest ? newestAnswerAt(film) : 0}
        lamp="parrot"
        label={titleOf(story, part, lang)}
        onPlay={() => setOver(false)}
        onEnd={() => setOver(true)}
      />
      {over && <p class="b-cap">{question}</p>}
    </div>
  );
}

type FilmsProps = {
  films: Film[];
  shown: number;
  onShow: (i: number) => void;
  newest?: boolean;
  fold: string;
  onFold: () => void;
};

/** What a family was sent, one video at a time, and the one thing to do with it. */
export function FamilyFilms({ films, shown, onShow, newest, fold, onFold }: FilmsProps) {
  const lang = useLang();
  const film = films[shown];
  return (
    <>
      {films.length > 1 && (
        <nav class="b-top b-which">
          {films.map(([telling], i) => (
            <button
              key={telling?.id}
              type="button"
              aria-current={i === shown ? 'true' : undefined}
              onClick={() => onShow(i)}
            >
              {telling && titleOf(telling.story, telling.part, lang)}
            </button>
          ))}
        </nav>
      )}
      {film && <FamilyFilm key={film[0]?.id} film={film} newest={newest} />}
      <div class="b-fold">
        <Flap onClick={onFold}>{fold}</Flap>
      </div>
    </>
  );
}
