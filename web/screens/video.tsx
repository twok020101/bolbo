import { useEffect, useRef, useState } from 'preact/hooks';
import type { Audience } from '../../shared/api.ts';
import type { Telling } from '../../shared/telling.ts';
import { ApiError, api } from '../api.ts';
import type { Sending } from '../audio/send.ts';
import { keepPlace } from '../book/kept.ts';
import { Button, Pair, TextButton } from '../design/parts/buttons.tsx';
import { Beside, Finished } from '../design/parts/finished.tsx';
import { Title } from '../design/parts/heading.tsx';
import { NameField } from '../design/parts/name.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { openWith } from '../feed.ts';
import { nextPart } from '../mine.ts';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { mount, type Player } from '../stage/stage.ts';
import { words } from '../words.ts';
import { hasNoWords } from './steps.ts';

type For = Exclude<Audience, 'me'>;

type Post =
  /** Until the voice is on the server, nobody else could hear it. */
  | { at: 'saving' }
  | { at: 'choosing' }
  /** `tapped`: straight after their choice, so the keyboard may come. */
  | { at: 'naming'; who: For; tapped: boolean }
  | { at: 'posting' }
  | { at: 'stopped'; why: ApiError['why']; who: For }
  /** The voice could not be put on the server. */
  | { at: 'unsaved' }
  /** The owner looks at it first. */
  | { at: 'held' };

type Props = {
  telling: Telling;
  sending: Sending;
  /** What it tells is not for everyone. */
  onlyFamily: boolean;
  /** Makes the video once more from the same words. */
  onRetry: () => void;
  onAgain: () => void;
};

/** Shares it, once its teller has a name. Undefined when it is out, otherwise what has to happen first. */
async function send(id: string, who: For, name?: string): Promise<Post | undefined> {
  try {
    const me = name ? await api.rename(name) : await api.me();
    if (!me.name) return { at: 'naming', who, tapped: false };
    const { review } = await api.share(id, who);
    return who === 'everyone' && review === 'held' ? { at: 'held' } : undefined;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { at: 'stopped', why: error.why, who };
  }
}

/** In milliseconds: the video has landed before it starts. */
const LANDED = 300;

/** Their finished video, from this phone's own copy, and who may see it. */
export function Video({ telling, sending, onlyFamily, onRetry, onAgain }: Props) {
  const all = words[useLang()];
  const text = all.video;
  const [post, setPost] = useState<Post>({ at: 'saving' });
  /** Asked while the voice is saved, so that a choice leads to the box for the name without a wait. */
  const nameless = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<Player>(null);
  const left = useRef(false);

  useEffect(() => {
    if (!stage.current) return;
    const film = mount(stage.current, [telling], { label: text.yours, replay: true });
    player.current = film;
    const timer = setTimeout(film.play, LANDED);
    sending.drawn.then(
      (thing) => thing && !left.current && film.setThing(0, thing),
      () => undefined, // their word stays on the card
    );
    api.me().then(
      ({ name }) => {
        nameless.current = !name;
      },
      () => undefined, // sharing asks again
    );
    sending.saved.then(
      () => !left.current && setPost({ at: 'choosing' }),
      () => !left.current && setPost({ at: 'unsaved' }),
    );
    return () => {
      left.current = true;
      clearTimeout(timer);
      film.destroy();
    };
  }, [telling, sending]);

  // The notice says that it goes on by itself.
  useEffect(() => {
    if (post.at !== 'stopped' || post.why !== 'offline') return;
    const goOn = () => share(post.who);
    addEventListener('online', goOn);
    return () => removeEventListener('online', goOn);
  }, [post]);

  async function share(who: For, name?: string) {
    player.current?.pause();
    // The first answer about their name may come only when they have typed one.
    if (nameless.current && !name) {
      nameless.current = false; // asked now, and from here on sharing finds out by itself
      return setPost({ at: 'naming', who, tapped: true });
    }
    setPost({ at: 'posting' });
    const next = await send(telling.id, who, name);
    if (left.current) return;
    if (next) return setPost(next);
    const toRead = nextPart([telling]);
    if (toRead) keepPlace(toRead.story, toRead.part);
    if (who === 'everyone') openWith(telling.id);
    go({ at: who === 'everyone' ? 'me' : 'family' }, { replace: true });
  }

  /** The voice is still saved when they leave early. */
  const toMe = () => go({ at: 'me' }, { replace: true });

  return (
    <section class="b-screen">
      <Finished video={<div ref={stage} />} onClose={toMe}>
        {under()}
      </Finished>
    </section>
  );

  function under() {
    switch (post.at) {
      case 'naming':
        return <NameField tapped={post.tapped} onName={(name) => share(post.who, name)} />;
      case 'held':
        return (
          <Notice what={text.held[0]} now={text.held[1]}>
            <Button onClick={toMe}>{all.me.title}</Button>
          </Notice>
        );
      case 'unsaved':
        return (
          <Notice what={all.trouble.failed[0]} now={text.onlyHere}>
            <Button onClick={onRetry}>{all.trouble.again}</Button>
          </Notice>
        );
      case 'stopped': {
        const [what, now] = all.trouble[post.why];
        return (
          <Notice what={what} now={now}>
            <Button onClick={() => share(post.who)}>{all.trouble.again}</Button>
          </Notice>
        );
      }
      default:
        return (
          <>
            {hasNoWords(telling) && post.at === 'choosing' && (
              <Beside>
                <p>{text.noWords}</p>
                <TextButton onClick={onRetry}>{all.trouble.again}</TextButton>
              </Beside>
            )}
            <Beside>
              <Title>{text[post.at]}</Title>
              {post.at !== 'posting' && <TextButton onClick={onAgain}>{text.again}</TextButton>}
            </Beside>
            <Pair>
              {!onlyFamily && (
                <Button disabled={post.at !== 'choosing'} onClick={() => share('everyone')}>
                  {text.everyone}
                </Button>
              )}
              <Button disabled={post.at !== 'choosing'} onClick={() => share('family')}>
                {text.family}
              </Button>
            </Pair>
          </>
        );
    }
  }
}
