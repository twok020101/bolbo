import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { TALK, TALK_IN_ALL } from '../../shared/limits.ts';
import { type Joined, openCleaner, prepareCleaner, type Voice } from '../audio/clean.ts';
import { type Recorder, record, type Take } from '../audio/recorder.ts';
import { secondsOf } from '../audio/sound.ts';
import { playMusic } from './music.ts';
import { describePhone } from './phone.ts';
import './sound.css';

/**
 * A test page for phones: can this one record, clean the sound and play it back? Nothing leaves the phone.
 * What it finds goes into a box, for the tester to copy and send back.
 */

type Phase = 'idle' | 'opening' | 'talking' | 'working' | 'done';
type Tracks = { before: string; after: string };
const quietNow = { said: 0, total: 0, level: 0, talking: false };

export function SoundLab() {
  const audio = useRef<HTMLAudioElement>(null);
  const recorder = useRef<Recorder>(null);
  const stopMusic = useRef<() => void>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [now, setNow] = useState(quietNow);
  const [tracks, setTracks] = useState<Tracks>();
  const [music, setMusic] = useState(false);
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [results, setResults] = useState<string[]>([]);
  const box = [phone, ...results].join('\n\n');

  useEffect(() => {
    describePhone().then(setPhone);
  }, []);

  useEffect(() => {
    if (phase !== 'talking') return;
    const timer = setInterval(() => {
      const mic = recorder.current;
      if (mic) setNow({ said: mic.said, total: mic.total, level: mic.level(), talking: mic.talking() });
    }, 100);
    return () => clearInterval(timer);
  }, [phase]);

  async function talk() {
    audio.current?.pause();
    switchMusic(false); // on some phones the microphone and music disturb each other
    for (const url of Object.values(tracks ?? {})) URL.revokeObjectURL(url);
    setTracks(undefined);
    setNote('');
    setNow(quietNow);
    setPhase('opening');
    prepareCleaner();
    try {
      const mic = await record({ talk: TALK, inAll: TALK_IN_ALL });
      recorder.current = mic;
      setPhase('talking');
      mic.ended.then((why) =>
        setNote(
          why === 'limit'
            ? 'That is the longest it records. Tap Done.'
            : 'The phone stopped the microphone. Tap Done to use what you said.',
        ),
      );
    } catch (error) {
      report([`Error while opening the microphone: ${explain(error)}`]);
      setNote('The microphone did not open. Copy the result below and send it.');
      setPhase('idle');
    }
  }

  async function done(mic: Recorder, player: HTMLAudioElement) {
    // All three belong to this tap, in this order: close the microphone, then let this player start sound later.
    const taking = mic.stop();
    const { said } = mic;
    unlock(player);
    setNow({ said, total: mic.total, level: 0, talking: false });
    setPhase('working');
    setNote('');

    const cleaner = openCleaner();
    const lines = [`Talking counted: ${seconds(said)}`];
    let step = 'decoding';
    try {
      const take = await taking;
      lines.push(...describeTake(take));
      step = 'cleaning';
      await cleaner.add(take.sound);
      const joined = await cleaner.join([], []);
      const voice = await cleaner.finish(0);
      lines.push(...describeVoice(joined, voice));
      const after = URL.createObjectURL(voice.mp3);
      setTracks({ before: URL.createObjectURL(take.file), after });
      if (take.lostEnd) setNote('This phone lost the end of the recording.');
      step = 'playing';
      await play(player, after);
      lines.push('Started playing by itself: yes');
    } catch (error) {
      lines.push(`Error while ${step}: ${explain(error)}`);
      setNote(
        step === 'playing'
          ? 'This phone did not let the sound start by itself. Tap Play after.'
          : `Something went wrong while ${step}. Copy the result below and send it.`,
      );
    } finally {
      cleaner.close();
      report(lines);
      setPhase('done');
    }
  }

  function report(lines: string[]) {
    setResults((before) => [...before, [`Telling ${before.length + 1}`, ...lines].join('\n')]);
  }

  function switchMusic(on: boolean) {
    stopMusic.current?.();
    stopMusic.current = on ? playMusic() : null;
    setMusic(on);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(box);
      setNote('Copied. Paste it in your reply.');
    } catch {
      setNote('This phone did not allow copying. Press and hold the text to copy it.');
    }
  }

  const replay = (url: string) => {
    if (audio.current)
      play(audio.current, url).catch((error) => setNote(`It did not play: ${explain(error)}`));
  };

  return (
    <main class="lab body" lang="en">
      <h1 class="title">Sound test</h1>
      <p>
        Tap Talk and speak for about 20 seconds. Stop for 3 seconds in the middle. Then tap Done and listen.
        Nothing is sent anywhere: your voice stays on this phone.
      </p>
      {/* biome-ignore lint/a11y/useMediaCaption: it plays back what the tester just said */}
      <audio ref={audio} />

      {phase === 'talking' ? (
        <button
          type="button"
          class="talk prompt"
          onClick={() => recorder.current && audio.current && done(recorder.current, audio.current)}
        >
          Done
        </button>
      ) : (
        <button
          type="button"
          class="talk prompt"
          disabled={phase === 'opening' || phase === 'working'}
          onClick={talk}
        >
          {{ idle: 'Talk', opening: 'Opening…', working: 'Cleaning…', done: 'Tell it again' }[phase]}
        </button>
      )}

      <div class="level">
        <i style={{ transform: `scaleX(${now.level})` }} />
      </div>
      <p>
        Talking: {seconds(now.said)} of {TALK}. In all: {seconds(now.total)} of {TALK_IN_ALL}.{' '}
        {now.talking ? 'Hears you.' : 'Quiet.'}
      </p>

      {note && (
        <p class="note" role="status">
          {note}
        </p>
      )}

      {tracks && (
        <Row>
          <button type="button" class="button" onClick={() => replay(tracks.before)}>
            Play before
          </button>
          <button type="button" class="button" onClick={() => replay(tracks.after)}>
            Play after
          </button>
          <button type="button" class="button" aria-pressed={music} onClick={() => switchMusic(!music)}>
            Music: {music ? 'on' : 'off'}
          </button>
        </Row>
      )}

      {results.length > 0 && (
        <>
          <pre class="small">{box}</pre>
          <button type="button" class="button" onClick={copy}>
            Copy the result
          </button>
        </>
      )}
    </main>
  );
}

const Row = ({ children }: { children: ComponentChildren }) => <div class="row">{children}</div>;

const seconds = (secs: number) => `${secs.toFixed(1)} s`;
const kilobytes = (file: Blob) => `${Math.round(file.size / 1024)} KB`;

function explain(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return error.cause ? `${error.message} (${error.cause})` : `${error.name}: ${error.message}`;
}

function describeTake({ sound, secs, lostEnd, file, decodeMs }: Take): string[] {
  const decoded = secondsOf(sound);
  return [
    `Recorded: ${file.type}, ${kilobytes(file)}`,
    `Length: ${seconds(secs)} by the clock, ${seconds(decoded)} decoded${lostEnd ? '. THE END WAS LOST' : ''}`,
    `Decoding took ${seconds(decodeMs / 1000)}`,
  ];
}

function describeVoice({ cuts, noise, noiseMs, cutMs, mp3Ms }: Joined, { mp3, secs }: Voice): string[] {
  const gone = cuts.reduce((sum, [from, to]) => sum + to - from, 0);
  return [
    `Noise removal: ${noise}, took ${seconds(noiseMs / 1000)}`,
    `Pauses cut: ${cuts.length}, ${seconds(gone)} in all, took ${seconds(cutMs / 1000)}`,
    `MP3 took ${seconds(mp3Ms / 1000)}`,
    `Cleaned: ${seconds(secs)}, ${kilobytes(mp3)}`,
  ];
}

async function play(player: HTMLAudioElement, url: string) {
  player.src = url;
  await player.play();
}

/** Plays a moment of silence. After that an iPhone lets this player start sound without another tap. */
function unlock(player: HTMLAudioElement) {
  // The real sound replaces it, which stops it early. That is not a failure.
  play(player, URL.createObjectURL(silence())).catch(() => undefined);
}

/** A tenth of a second of nothing, as a WAV file: 8,000 samples a second, one byte each. */
function silence(): Blob {
  const samples = new Uint8Array(800).fill(128);
  const head = new DataView(new ArrayBuffer(44));
  const text = (at: number, letters: string) => {
    for (let i = 0; i < letters.length; i++) head.setUint8(at + i, letters.charCodeAt(i));
  };
  text(0, 'RIFF');
  head.setUint32(4, 36 + samples.length, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); // plain samples
  head.setUint16(22, 1, true); // one channel
  head.setUint32(24, 8000, true);
  head.setUint32(28, 8000, true);
  head.setUint16(32, 1, true);
  head.setUint16(34, 8, true);
  text(36, 'data');
  head.setUint32(40, samples.length, true);
  return new Blob([head, samples], { type: 'audio/wav' });
}
