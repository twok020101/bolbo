import { useState } from 'preact/hooks';
import type { TellingView } from '../../shared/api.ts';
import type { Story } from '../../shared/story.ts';
import { TextButton } from '../design/parts/buttons.tsx';
import { Page } from '../design/parts/page.tsx';
import { sendLink } from '../link.ts';
import { toPath } from '../route.ts';
import { useLang } from '../session.ts';
import { musicOf } from '../stage/files.ts';
import { musicOn, setMusic } from '../stage/stage.ts';
import { usePage, usePart } from '../stories.ts';
import { words } from '../words.ts';

/** What can be on the page under a video, below its fold. */

type LinksProps = {
  view: TellingView;
  story: Story;
  /** Missing when the fold does the same. */
  onNext?: () => void;
  /** They want to report it, or to delete their own. Both ask once more. */
  onAsk: (to: 'report' | 'remove') => void;
};

/** The line this part stops on, and the smaller choices. */
export function Links({ view: { telling, teller, mine, audience }, story, onNext, onAsk }: LinksProps) {
  const lang = useLang();
  const say = words[lang];
  const { id, part } = telling;
  const last = usePart(story.id, part)?.last[lang];
  return (
    <>
      {last && (
        <p class="peek" lang={lang}>
          {last}
        </p>
      )}
      <div class="links">
        {onNext && <TextButton onClick={onNext}>{say.watch.nextVideo}</TextButton>}
        {audience === 'everyone' && (
          <Send id={id} title={`${story.title[lang]}, ${say.part(part)}: ${teller.name}`} />
        )}
        {musicOf(story.id) && <Music />}
        <TextButton onClick={() => onAsk(mine ? 'remove' : 'report')}>
          {mine ? say.watch.remove : say.watch.report}
        </TextButton>
      </div>
    </>
  );
}

/** The page that comes up over the video, before the screen it belongs to. */
export function NextPage({ story, part }: { story: Story; part: number }) {
  const lang = useLang();
  const page = usePage(story.id, part);
  return typeof page === 'object' ? <Page story={story} part={part} lang={lang} {...page} /> : null;
}

function Send({ id, title }: { id: string; title: string }) {
  const { send, copied } = words[useLang()].watch;
  const [done, setDone] = useState(false);
  const onSend = async () => {
    // It may be refused. The same link is in the browser's address bar.
    const how = await sendLink(toPath({ at: 'watch', id }), title);
    setDone(how === 'copied');
  };
  return <TextButton onClick={onSend}>{done ? copied : send}</TextButton>;
}

function Music() {
  const { musicOff, musicOn: turnOn } = words[useLang()].watch;
  const [on, setOn] = useState(musicOn);
  const onTap = () => {
    setMusic(!on);
    setOn(!on);
  };
  return <TextButton onClick={onTap}>{on ? musicOff : turnOn}</TextButton>;
}
