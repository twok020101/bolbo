import type { TellingView } from '../../shared/api.ts';
import { Flap } from '../design/parts/buttons.tsx';
import { OpenPage } from '../design/parts/laptop.tsx';
import { Page } from '../design/parts/page.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { storyOf } from '../stories.ts';
import { askNext } from '../tellings.ts';
import { words } from '../words.ts';
import { usePart } from './part.ts';

type Props = {
  view: TellingView;
  /** They opened the next part here. */
  opened: boolean;
  onOpen: (id: string) => void;
  /** False at the end of the feed, which has its own fold. */
  fold: boolean;
};

/** On a laptop: the words of this part beside its video, open at the end. */
export function Beside({ view, opened, onOpen, fold }: Props) {
  const lang = useLang();
  const say = words[lang];
  const { id, story: storyId, part: told } = view.telling;
  const part = opened ? told + 1 : told;
  const page = usePart(storyId, part);
  const story = storyOf(storyId);
  if (!story) return null;

  const [label, onFold] = opened
    ? [say.read.tellIt, () => go({ at: 'tell', story: storyId, part })]
    : told < story.parts
      ? [
          say.watch.next,
          () => {
            askNext(view);
            onOpen(id);
          },
        ]
      : [say.read.startOver, () => go({ at: 'read', story: storyId, part: 1 })];

  return (
    <OpenPage key={`${storyId}/${part}/${opened}`} from={opened ? 'start' : 'end'}>
      {page && <Page story={story} part={part} lang={lang} {...page} />}
      {fold && <Flap onClick={onFold}>{label}</Flap>}
    </OpenPage>
  );
}
