import { MEET_IN_ALL, PIECE_BYTES } from '../shared/limits.ts';

/** In kilobits a second, by the number in the frame's header. */
const BITRATES = {
  mpeg1: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  mpeg2: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const RATES = [44_100, 48_000, 32_000];

type Frame = { at: number; bytes: number; secs: number };

/** Every frame of a file, or null when there is anything else in it. */
function framesOf(file: Uint8Array): Frame[] | null {
  const frames: Frame[] = [];
  for (let at = 0; at < file.length; ) {
    const frame = readFrame(file, at);
    if (!frame) return null;
    frames.push({ at, ...frame });
    at += frame.bytes;
  }
  return frames;
}

/** How long an MP3 plays, in seconds. Null unless the whole file is MP3 frames, so nothing else can be uploaded as one. */
export function mp3Seconds(file: Uint8Array): number | null {
  const frames = framesOf(file);
  return frames?.length ? frames.reduce((sum, { secs }) => sum + secs, 0) : null;
}

/** One turn of someone who talks to a book. An MP3 comes out a little longer than what was recorded. */
export function isTurn(mp3: ArrayBuffer): boolean {
  const secs = mp3.byteLength <= PIECE_BYTES ? mp3Seconds(new Uint8Array(mp3)) : null;
  return secs !== null && secs > 0 && secs <= MEET_IN_ALL + 1;
}

/** About `secs` seconds from `from` on, or what there is. Null when it isn't an MP3. */
export function cutMp3(file: Uint8Array, from: number, secs: number): ArrayBuffer | null {
  const frames = framesOf(file);
  if (!frames) return null;
  let time = 0;
  const inside = frames.filter((frame) => {
    const starts = time;
    time += frame.secs;
    return starts >= from && time <= from + secs;
  });
  const [first, last] = [inside[0], inside.at(-1)];
  return first && last ? file.slice(first.at, last.at + last.bytes).buffer : new ArrayBuffer(0);
}

/** The same sound without these parts of it, in seconds. Null when it isn't an MP3, or nothing is left. */
export function withoutParts(file: Uint8Array, parts: { from: number; to: number }[]): ArrayBuffer | null {
  let time = 0;
  const kept = (framesOf(file) ?? []).filter(({ secs }) => {
    const starts = time;
    time += secs;
    return parts.every(({ from, to }) => time <= from || starts >= to);
  });
  const all = new Uint8Array(kept.reduce((sum, { bytes }) => sum + bytes, 0));
  let at = 0;
  for (const frame of kept) {
    all.set(file.subarray(frame.at, frame.at + frame.bytes), at);
    at += frame.bytes;
  }
  return at ? all.buffer : null;
}

/** How long a clip from a service sounds, whatever stands around it. */
export const secondsOfSound = (mp3: ArrayBuffer): number =>
  soundIn(new Uint8Array(mp3)).reduce((sum, { secs }) => sum + secs, 0);

/**
 * One MP3 that lasts `secs`, where each clip starts at its time, or as soon as the one before it is over. Null when there
 * is no sound in a clip, or another kind of sound than in the first one.
 */
export function joinMp3s(clips: { at: number; mp3: ArrayBuffer }[], secs: number): ArrayBuffer | null {
  const frames: { bytes: Uint8Array; secs: number }[] = [];
  let time = 0;
  const add = (frame: { bytes: Uint8Array; secs: number }) => {
    frames.push(frame);
    time += frame.secs;
  };
  let silent: { bytes: Uint8Array; secs: number } | undefined;
  const waitUntil = (then: number) => {
    while (silent && time + silent.secs / 2 < then) add(silent);
  };
  for (const { at, mp3 } of clips) {
    const sound = soundIn(new Uint8Array(mp3));
    const first = sound[0];
    if (!first) return null;
    silent ??= { ...first, bytes: silenceLike(first.bytes) };
    if (kindOf(first.bytes) !== kindOf(silent.bytes)) return null;
    waitUntil(at);
    sound.forEach(add);
  }
  waitUntil(secs);

  const joined = new Uint8Array(frames.reduce((sum, { bytes }) => sum + bytes.length, 0));
  let at = 0;
  for (const { bytes } of frames) {
    joined.set(bytes, at);
    at += bytes.length;
  }
  return joined.buffer;
}

/**
 * The frames with sound, whatever stands before, between or after them, such as a title. One counts when another follows
 * it, or the end. Encoders put a first frame with the length of the file in front, which would be wrong once joined.
 */
function soundIn(file: Uint8Array): { bytes: Uint8Array; secs: number }[] {
  const frames: { bytes: Uint8Array; secs: number }[] = [];
  let at = 0;
  while (at < file.length) {
    const frame = readFrame(file, at);
    const end = at + (frame?.bytes ?? 0);
    if (frame && (end === file.length || readFrame(file, end))) {
      frames.push({ bytes: file.subarray(at, end), secs: frame.secs });
      at = end;
    } else at++;
  }
  return frames[0] && hasLength(frames[0].bytes) ? frames.slice(1) : frames;
}

const hasLength = (frame: Uint8Array) => /Xing|Info|VBRI/.test(String.fromCharCode(...frame.subarray(4, 44)));

/** The version, the rate and whether it is stereo. A player can't change those halfway. */
const kindOf = ([, kind = 0, sizes = 0, channels = 0]: Uint8Array) =>
  `${kind & 0x18} ${sizes & 0x0c} ${channels >> 6 === 3}`;

/** A frame with this one's settings and nothing in it. All the same size, so that players know how long the file is. */
function silenceLike([sync = 0, kind = 0, sizes = 0, channels = 0]: Uint8Array): Uint8Array {
  const header = Uint8Array.of(sync, kind | 1, sizes & ~2, channels); // without a checksum, and without padding
  const silent = new Uint8Array(readFrame(header, 0)?.bytes ?? 0);
  silent.set(header);
  return silent;
}

function readFrame(file: Uint8Array, at: number): { bytes: number; secs: number } | null {
  const [sync = 0, kind = 0, sizes = 0] = file.subarray(at, at + 3);
  const version = (kind >> 3) & 3; // 3 is MPEG-1, 2 is MPEG-2, 0 is MPEG-2.5
  const isLayer3 = ((kind >> 1) & 3) === 1;
  if (sync !== 0xff || kind < 0xe0 || version === 1 || !isLayer3) return null;

  const bitrate = BITRATES[version === 3 ? 'mpeg1' : 'mpeg2'][(sizes >> 4) - 1];
  const fullRate = RATES[(sizes >> 2) & 3];
  if (!bitrate || !fullRate) return null;

  const rate = fullRate / (version === 3 ? 1 : version === 2 ? 2 : 4);
  const samples = version === 3 ? 1152 : 576;
  const padding = (sizes >> 1) & 1;
  return { bytes: Math.floor((samples / 8) * ((bitrate * 1000) / rate)) + padding, secs: samples / rate };
}
