import { useEffect, useState } from 'preact/hooks';
import type { Lang } from '../../shared/story.ts';
import { Brothers } from '../design/parts/brothers.tsx';
import { Button, Pair } from '../design/parts/buttons.tsx';
import { Mark } from '../design/parts/mark.tsx';
import '../design/parts/opening.css';
import { go } from '../route.ts';
import { readingNow, setLang } from '../session.ts';
import { still } from '../stage/motion.ts';
import { unlock } from '../stage/stage.ts';
import { words } from '../words.ts';

/** The puppets lift off and the name is said before the story opens. In milliseconds. */
const FAREWELL = 700;
const CALM_FAREWELL = 150;

/** The first visit: one tap chooses the language, and lets sound start later without another one. */
export function Open() {
  const [chosen, setChosen] = useState(false);

  useEffect(() => {
    if (!chosen) return;
    const id = setTimeout(() => go(readingNow(), { replace: true }), still() ? CALM_FAREWELL : FAREWELL);
    return () => clearTimeout(id);
  }, [chosen]);

  const choose = (lang: Lang) => {
    if (chosen) return;
    unlock();
    setLang(lang);
    setChosen(true);
  };

  return (
    <section class="b-screen b-open">
      <Brothers leaving={chosen} />
      <Mark talking={chosen} />
      <div class="foot">
        <h1>
          <span lang="hi">{words.hi.read.chooseLang}</span>
          <span lang="en">{words.en.read.chooseLang}</span>
        </h1>
        <Pair>
          <Button lang="hi" onClick={() => choose('hi')}>
            {words.en.otherLang}
          </Button>
          <Button lang="en" onClick={() => choose('en')}>
            {words.hi.otherLang}
          </Button>
        </Pair>
      </div>
    </section>
  );
}
