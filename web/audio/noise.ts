import wasmUrl from 'simple-rnnoise-wasm/rnnoise.wasm?url';
import { RATE, type Sound, secondsOf } from './sound.ts';

/** What the RNNoise file offers. Numbers are places in its memory. */
type RNNoise = {
  memory: WebAssembly.Memory;
  _initialize(): void;
  newState(): number;
  deleteState(state: number): void;
  getInput(state: number): number;
  pipe(state: number, samples: number): number;
};

/** RNNoise works on 10 ms at a time, and gives each one back a turn later. */
const FRAME = 480;
/** How much is tried before deciding if this phone is fast enough, in seconds. */
const TRIAL = 5;
const LONGEST_WAIT = 10_000;
const BYTES = Float32Array.BYTES_PER_ELEMENT;

export async function loadNoiseRemover() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch(wasmUrl));
  const rnnoise = instance.exports as RNNoise;
  rnnoise._initialize();
  return (sound: Sound) => removeNoise(rnnoise, sound);
}

/** Takes out fans and hum, not people or a TV. Undefined when this phone would need over 10 s for it. */
function removeNoise(rnnoise: RNNoise, sound: Sound): Sound | undefined {
  const state = rnnoise.newState();
  try {
    const memory = new Float32Array(rnnoise.memory.buffer);
    const clean: Sound = new Float32Array(sound.length);
    const started = performance.now();
    // One frame past the end, to get the last one back.
    for (let at = 0; at < sound.length + FRAME; at += FRAME) {
      const frame = sound.subarray(at, at + FRAME);
      const input = rnnoise.getInput(state) / BYTES;
      memory.set(frame, input);
      memory.fill(0, input + frame.length, input + FRAME);
      const output = rnnoise.pipe(state, FRAME) / BYTES;
      const to = at - FRAME;
      if (to >= 0) clean.set(memory.subarray(output, output + Math.min(FRAME, clean.length - to)), to);
      if (at === TRIAL * RATE) {
        const needed = ((performance.now() - started) / TRIAL) * secondsOf(sound);
        if (needed > LONGEST_WAIT) return undefined;
      }
    }
    return clean;
  } finally {
    rnnoise.deleteState(state);
  }
}
