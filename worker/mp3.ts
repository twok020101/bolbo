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

/**
 * One MP3 that lasts `secs`, where each clip starts at its time, or as soon as the one before it is over. The clips have
 * to come from the same service with the same settings. Null when one of them isn't an MP3.
 */
export function joinMp3s(clips: { at: number; mp3: ArrayBuffer }[], secs: number): ArrayBuffer | null {
  const parts: Uint8Array[] = [];
  let silent: { bytes: Uint8Array; secs: number } | undefined;
  let time = 0;
  const waitUntil = (then: number) => {
    while (silent && time + silent.secs / 2 < then) {
      parts.push(silent.bytes);
      time += silent.secs;
    }
  };
  for (const { at, mp3 } of clips) {
    const file = withoutTags(new Uint8Array(mp3));
    const [first, ...rest] = framesOf(file) ?? [];
    if (!first) return null;
    silent ??= { bytes: silenceLike(file.subarray(0, first.bytes)), secs: first.secs };
    waitUntil(at);
    // It says how long this clip is, and a player would take that for the whole file.
    const start = hasLength(file.subarray(0, first.bytes)) ? first.bytes : 0;
    parts.push(file.subarray(start));
    time += [...(start ? [] : [first]), ...rest].reduce((sum, frame) => sum + frame.secs, 0);
  }
  waitUntil(secs);

  const joined = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined.buffer;
}

/** A frame with this one's settings and nothing in it. All the same size, so that players know how long the file is. */
function silenceLike(frame: Uint8Array): Uint8Array {
  const [sync = 0, kind = 0, sizes = 0, channels = 0] = frame;
  const header = [sync, kind | 1, sizes & ~2, channels]; // without a checksum, and without padding
  const bytes = readFrame(Uint8Array.from(header), 0)?.bytes ?? frame.length;
  return Uint8Array.from({ length: bytes }, (_, i) => header[i] ?? 0);
}

/** Encoders put a first frame with the length of the file in front, under one of these names. */
const hasLength = (frame: Uint8Array) => /Xing|Info|VBRI/.test(String.fromCharCode(...frame.subarray(4, 44)));

/** Without the title and such that may stand before the sound (ID3v2) and after it (ID3v1). */
function withoutTags(file: Uint8Array): Uint8Array {
  const says = (at: number, name: string) =>
    String.fromCharCode(...file.subarray(at, at + name.length)) === name;
  const [a = 0, b = 0, c = 0, d = 0] = file.subarray(6, 10);
  const start = says(0, 'ID3') ? 10 + (a << 21) + (b << 14) + (c << 7) + d : 0;
  const end = file.length - 128;
  return file.subarray(start, end > start && says(end, 'TAG') ? end : file.length);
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
