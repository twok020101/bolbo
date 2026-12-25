/** Silent MP3 frames of 36 ms: 8 kbit/s at 16 kHz. */
export function silence(secs: number): ArrayBuffer {
  const frames = new Uint8Array(36 * Math.round(secs / 0.036));
  for (let at = 0; at < frames.length; at += 36) frames.set([0xff, 0xf3, 0x18, 0xc4], at);
  return frames.buffer;
}
