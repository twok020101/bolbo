/**
 * Lays the last `fade` samples over the first ones. Played in a loop, its end then runs into its start, wherever the
 * tune was cut off.
 */
export function seamless(sound: Float32Array, fade: number): Float32Array<ArrayBuffer> {
  const looped = new Float32Array(sound.subarray(0, sound.length - fade));
  for (let i = 0; i < fade; i++) {
    const turn = (i / fade) * (Math.PI / 2);
    looped[i] = (sound[i] ?? 0) * Math.sin(turn) + (sound[looped.length + i] ?? 0) * Math.cos(turn);
  }
  return looped;
}
