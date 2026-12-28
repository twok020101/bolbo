/**
 * /lab/stage: tries the puppet stage on a phone. `?film=2/kites` opens one scene, `?bare` shows nothing else, and
 * `?story=alice&film=101/rabbit` is a scene of another book.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import sample from '../../shared/sample-telling.json';
import sampleVoice from '../../shared/sample-voice.mp3?url';
import type { Film, Mood, Telling } from '../../shared/telling.ts';
import { ANSWER } from '../../shared/telling.ts';
import { loadStage, pictureOf } from '../stage/files.ts';
import { sharedAudio } from '../stage/player.ts';
import { mount, musicOn, type Player, setMusic } from '../stage/stage.ts';
import './stage.css';
import { familyFilm, sceneFilm } from './trial.ts';

const asked = new URLSearchParams(location.search);
const OURS = 'bade-bhai-sahab';
const STORY = asked.get('story') ?? OURS;
/** What we retold, or the first chapter of a whole book. */
const PARTS = [OURS, 'kabuliwala'].includes(STORY) ? [1, 2, 3] : [101, 102, 103, 104];
const SLOW = 0.25;

/** An iPhone cannot play a file that ships with the app, so it is turned into one that lives in the page. */
async function sampleTelling(): Promise<Telling> {
  const voice = await fetch(sampleVoice);
  const url = URL.createObjectURL(await voice.blob());
  return { ...(sample as Telling), audio: { ...(sample as Telling).audio, url } };
}

/** What the picture service sends: a thing on a plain, light background. */
async function madeDrawing(): Promise<string> {
  const picture = new Image();
  picture.src = pictureOf(OURS, 'icon-comic');
  await picture.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.fillStyle = '#f6f3ec';
    pen.fillRect(0, 0, 768, 768);
    pen.drawImage(picture, 161, 94, 445, 580);
  }
  return canvas.toDataURL('image/jpeg', 0.9);
}

async function filmOf(name: string): Promise<Film> {
  const [part = '', scene = ''] = name.split('/');
  if (name === 'sample') return [await sampleTelling()];
  if (name === 'family') return familyFilm(await sampleTelling());
  // What scripts/try-looks.ts made, served beside the page while someone looks at it.
  if (part === 'look') return [await (await fetch(`/looks/${scene}.json`)).json()];
  const mood = asked.get('mood') as Mood | null;
  const [id = '', failed] = scene.split(':');
  const film = sceneFilm(await loadStage(STORY, Number(part)), Number(part), id, !failed);
  for (const telling of film) {
    telling.story = STORY;
    if (mood) telling.look = { mood, size: {} };
  }
  return film;
}

/** Every scene of every part, as names for `filmOf`. */
async function everyScene(): Promise<string[]> {
  const stages = await Promise.all(PARTS.map((part) => loadStage(STORY, part)));
  return stages.flatMap(({ scenes }, i) => [...Object.keys(scenes), ANSWER].map((id) => `${PARTS[i]}/${id}`));
}

/** Frames in the last second, and the longest wait between two of them. */
function useSpeed(): string {
  const [speed, setSpeed] = useState('');
  useEffect(() => {
    let frame = 0;
    let [frames, worst, last, since] = [0, 0, performance.now(), performance.now()];
    const count = (now: number) => {
      frames++;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - since > 1000) {
        setSpeed(`${frames} fps, worst ${Math.round(worst)} ms`);
        [frames, worst, since] = [0, 0, now];
      }
      frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, []);
  return speed;
}

const phoneMatchMedia = window.matchMedia.bind(window);

export function StageLab() {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<Player | undefined>(undefined);
  const [names, setNames] = useState<string[]>([]);
  const [name, setName] = useState(asked.get('film') ?? 'sample');
  const [reel, setReel] = useState(asked.has('reel'));
  const [calm, setCalm] = useState(asked.has('calm'));
  const [slow, setSlow] = useState(false);
  const [music, setMusicShown] = useState(musicOn());
  const [at, setAt] = useState({ t: 0, secs: 1, state: 'loading' });
  const speed = useSpeed();

  useEffect(() => {
    void everyScene().then(setNames);
  }, []);

  useEffect(() => {
    // The stage asks the phone whether to move less. Here the page answers for it.
    window.matchMedia = calm ? () => ({ matches: true }) as MediaQueryList : phoneMatchMedia;
    let gone = false;
    let secs = 1;
    void filmOf(name).then((film) => {
      if (gone || !box.current) return;
      secs = film.reduce((sum, { audio }) => sum + audio.secs, 0);
      setAt({ t: 0, secs, state: 'paused' });
      player.current = mount(box.current, film, { label: name, posed: asked.has('posed') });
      // For the browser's console and the tests.
      Object.assign(window, { player: player.current });
      void player.current.ready.then(() => box.current?.setAttribute('data-ready', name));
    });
    const watch = setInterval(() => {
      const { t = 0, playing, ended } = player.current ?? {};
      setAt({ t, secs, state: playing ? 'playing' : ended ? 'ended' : 'paused' });
    }, 100);
    return () => {
      gone = true;
      clearInterval(watch);
      box.current?.removeAttribute('data-ready');
      player.current?.destroy();
      player.current = undefined;
    };
  }, [name, calm]);

  useEffect(() => {
    let frame = 0;
    const slowDown = () => {
      sharedAudio().playbackRate = slow ? SLOW : 1;
      for (const animation of box.current?.getAnimations({ subtree: true }) ?? []) {
        animation.playbackRate = slow ? SLOW : 1;
      }
      frame = requestAnimationFrame(slowDown);
    };
    if (slow) slowDown();
    else sharedAudio().playbackRate = 1;
    return () => cancelAnimationFrame(frame);
  }, [slow]);

  const draw = async () => {
    const picture = await madeDrawing();
    for (const i of name === 'family' ? [0, 1, 2, 3] : [0]) {
      player.current?.setThing(i, { said: '', state: 'ready', picture });
    }
  };

  return (
    <div class="stage-lab">
      <div class="video" data-reel={reel || undefined} ref={box} />
      {asked.has('bare') || (
        <div class="controls">
          <select aria-label="Film" value={name} onChange={(e) => setName(e.currentTarget.value)}>
            {['sample', 'family', ...names].map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
          <button type="button" onClick={() => void draw()}>
            Drawing arrives
          </button>
          <label>
            <input type="checkbox" checked={reel} onChange={(e) => setReel(e.currentTarget.checked)} /> In a
            reel
          </label>
          <label>
            <input type="checkbox" checked={calm} onChange={(e) => setCalm(e.currentTarget.checked)} /> Less
            movement
          </label>
          <label>
            <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.currentTarget.checked)} /> Slow
          </label>
          <label>
            <input
              type="checkbox"
              checked={music}
              onChange={(e) => {
                setMusic(e.currentTarget.checked);
                setMusicShown(e.currentTarget.checked);
              }}
            />{' '}
            Music
          </label>
          <output data-state={at.state}>
            {at.t.toFixed(1)} s, {at.state}, {speed}
          </output>
          <input
            type="range"
            aria-label="Seek"
            min={0}
            max={at.secs}
            step={0.05}
            value={at.t}
            onInput={(e) => player.current?.seek(Number(e.currentTarget.value))}
          />
        </div>
      )}
    </div>
  );
}
