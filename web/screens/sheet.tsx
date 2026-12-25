import { useState } from 'preact/hooks';
import type { TellingView } from '../../shared/api.ts';
import type { Story } from '../../shared/story.ts';
import { Button, Pair, TextButton } from '../design/parts/buttons.tsx';
import { Page } from '../design/parts/page.tsx';
import { toPath } from '../route.ts';
import { useLang } from '../session.ts';
import { musicOf } from '../stage/files.ts';
import { musicOn, setMusic } from '../stage/stage.ts';
import { words } from '../words.ts';
import { usePart } from './part.ts';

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
  const last = usePart(story.id, part)?.text.last[lang];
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

type SureProps = { to: 'report' | 'remove'; onYes: () => void; onNo: () => void };

export function Sure({ to, onYes, onNo }: SureProps) {
  const { sure, yes, no } = words[useLang()].watch;
  return (
    <div class="sure" role="alert">
      <p>{sure[to]}</p>
      <Pair>
        <Button onClick={onYes}>{yes[to]}</Button>
        <Button onClick={onNo}>{no}</Button>
      </Pair>
    </div>
  );
}

/** The page that comes up over the video, before the screen it belongs to. */
export function NextPage({ story, part }: { story: Story; part: number }) {
  const lang = useLang();
  const page = usePart(story.id, part);
  return page ? <Page story={story} part={part} lang={lang} {...page} /> : null;
}

function Send({ id, title }: { id: string; title: string }) {
  const { send, copied } = words[useLang()].watch;
  const [done, setDone] = useState(false);
  const url = location.origin + toPath({ at: 'watch', id });
  const onSend = () => {
    // It rejects when they change their mind.
    if (navigator.share) navigator.share({ title, url }).catch(() => undefined);
    // It may be refused. The same link is in the browser's address bar.
    else
      navigator.clipboard.writeText(url).then(
        () => setDone(true),
        () => undefined,
      );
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
