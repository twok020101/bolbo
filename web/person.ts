import { api } from './api.ts';

let joined: Promise<unknown> | undefined;

/** Reading and watching work without a cookie. Whoever asks the server to do something gets one first. */
export async function asPerson<T>(act: () => Promise<T>): Promise<T> {
  joined ??= api.join();
  try {
    await joined;
  } catch (error) {
    joined = undefined;
    throw error;
  }
  return act();
}
