import { LIVE_PIECE, LIVE_RATE } from '../../shared/limits.ts';
import { newThinner, toWhole } from './samples.ts';

/** Runs where the browser handles sound: hands over what the microphone hears, a piece at a time. */

// TypeScript doesn't know this place.
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, kind: new () => AudioWorkletProcessor): void;

const SIZE = LIVE_PIECE * LIVE_RATE;

class Samples extends AudioWorkletProcessor {
  private readonly thin = newThinner(sampleRate, LIVE_RATE);
  private piece = new Int16Array(SIZE);
  private filled = 0;

  process([input]: Float32Array[][]): boolean {
    for (const sample of this.thin(input?.[0] ?? new Float32Array())) {
      this.piece[this.filled] = toWhole(sample);
      this.filled++;
      if (this.filled < SIZE) continue;
      this.port.postMessage(this.piece.buffer, [this.piece.buffer]);
      this.piece = new Int16Array(SIZE);
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor('samples', Samples);
