import wasmUrl from 'wasm-media-encoders/wasm/mp3?url';
import { newMp3 } from './encoder.ts';

export type { Mp3 } from './encoder.ts';

export const loadMp3 = async () => newMp3(await WebAssembly.compileStreaming(fetch(wasmUrl)));
