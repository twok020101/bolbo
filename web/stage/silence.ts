/** A sound file with nothing in it. Made here, because an iPhone cannot play files that ship with the app. */
export function silence(seconds: number): Blob {
  const rate = 8000;
  const samples = Math.round(rate * seconds);
  const file = new DataView(new ArrayBuffer(44 + samples));
  const text = (at: number, letters: string) => {
    for (const [i, letter] of [...letters].entries()) file.setUint8(at + i, letter.charCodeAt(0));
  };
  // The header of a WAV file: one channel, 8 bits a sample.
  text(0, 'RIFF');
  file.setUint32(4, 36 + samples, true);
  text(8, 'WAVEfmt ');
  file.setUint32(16, 16, true);
  file.setUint16(20, 1, true);
  file.setUint16(22, 1, true);
  file.setUint32(24, rate, true);
  file.setUint32(28, rate, true);
  file.setUint16(32, 1, true);
  file.setUint16(34, 8, true);
  text(36, 'data');
  file.setUint32(40, samples, true);
  // In 8 bits the middle, 128, is no sound.
  new Uint8Array(file.buffer, 44).fill(128);
  return new Blob([file], { type: 'audio/wav' });
}
