/** In kilobits a second, by the number in the frame's header. */
const BITRATES = {
  mpeg1: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  mpeg2: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const RATES = [44_100, 48_000, 32_000];

/** How long an MP3 plays, in seconds. Null unless the whole file is MP3 frames, so nothing else can be uploaded as one. */
export function mp3Seconds(file: Uint8Array): number | null {
  let secs = 0;
  let at = 0;
  while (at < file.length) {
    const frame = readFrame(file, at);
    if (!frame) return null;
    secs += frame.secs;
    at += frame.bytes;
  }
  return at ? secs : null;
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
