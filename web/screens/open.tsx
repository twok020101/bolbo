import { useEffect, useState } from 'preact/hooks';
import type { Lang } from '../../shared/story.ts';
import { Brothers } from '../design/parts/brothers.tsx';
import { Button, Pair } from '../design/parts/buttons.tsx';
import { Title } from '../design/parts/heading.tsx';
import { Mark } from '../design/parts/mark.tsx';
import '../design/parts/opening.css';
import { useWide } from '../design/parts/wide.ts';
import { go } from '../route.ts';
import { setLang } from '../session.ts';
import { still } from '../stage/motion.ts';
import { unlock } from '../stage/stage.ts';
import { words } from '../words.ts';

/** The puppets lift off and the name is said before the next screen. In milliseconds. */
const FAREWELL = 700;
const CALM_FAREWELL = 150;

/** The first visit: which language, and then books or videos. */
export function Open() {
  const [lang, choose] = useState<Lang>();
  const [to, leaveFor] = useState<'books' | 'watch'>();
  const wide = useWide();

  useEffect(() => {
    if (!to) return;
    const id = setTimeout(() => go({ at: to }, { replace: true }), still() ? CALM_FAREWELL : FAREWELL);
    return () => clearTimeout(id);
  }, [to]);

  return (
    <section class="b-screen b-full b-open">
      <Brothers leaving={to !== undefined} />
      <Mark talking={to !== undefined} />
      {wide && <WhatItIs lang={lang} gone={to !== undefined} />}
      {lang ? (
        <WhereTo key="where" lang={lang} onChoose={(place) => to ?? leaveFor(place)} />
      ) : (
        <WhichLang key="lang" onChoose={choose} />
      )}
    </section>
  );
}

/** On a laptop there is room between the brothers to say what this is, in both languages until they chose one. */
const WhatItIs = ({ lang, gone }: { lang?: Lang; gone: boolean }) => (
  <div class="what" data-gone={gone}>
    {(lang ? [lang] : (['hi', 'en'] as const)).map((each) => (
      <p key={each} lang={each}>
        {words[each].open.what}
      </p>
    ))}
  </div>
);

function WhichLang({ onChoose }: { onChoose: (lang: Lang) => void }) {
  const choose = (lang: Lang) => {
    setLang(lang);
    onChoose(lang);
  };
  return (
    <div class="foot">
      <h1>
        <span lang="hi">{words.hi.open.chooseLang}</span>
        <span lang="en">{words.en.open.chooseLang}</span>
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
  );
}

/** Two equal choices. A phone lets sound start later only when it was allowed inside a tap, and this is that tap. */
function WhereTo({ lang, onChoose }: { lang: Lang; onChoose: (to: 'books' | 'watch') => void }) {
  const { open } = words[lang];
  const choose = (to: 'books' | 'watch') => {
    unlock();
    onChoose(to);
  };
  return (
    <div class="foot">
      <Title>{open.ask}</Title>
      <Pair>
        <Button onClick={() => choose('books')}>{open.read}</Button>
        <Button onClick={() => choose('watch')}>{open.watch}</Button>
      </Pair>
    </div>
  );
}
