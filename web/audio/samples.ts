/** Turns the microphone's samples into fewer ones: each is the mean of those that fall into it. */
export function newThinner(from: number, to: number): (samples: Float32Array) => number[] {
  const step = from / to;
  let [sum, count, seen, made] = [0, 0, 0, 0];
  return (samples) => {
    const thin: number[] = [];
    for (const x of samples) {
      sum += x;
      count++;
      seen++;
      if (seen < (made + 1) * step) continue;
      thin.push(sum / count);
      made++;
      sum = count = 0;
    }
    return thin;
  };
}

/** As the 16-bit numbers that Saaras takes. */
export const toWhole = (sample: number): number => Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
