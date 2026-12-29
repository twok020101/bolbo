import type { z } from 'zod';
import { Refused } from '../refused.ts';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** What it takes to call a paid service. In the app only `paid()` gives these out, once the money is set aside. */
export type Ticket = {
  key: string;
  fetch: Fetch;
  signal: AbortSignal;
  /** Told what each call costs, in paise, by those that know it beforehand. */
  count?: (paise: number) => void;
};

/** Sends one request and reads the reply. Whatever goes wrong out there becomes a refusal. */
export async function send<T extends z.ZodType>(
  { fetch, signal }: Ticket,
  url: string,
  init: RequestInit,
  shape: T,
): Promise<z.infer<T>> {
  try {
    const reply = await fetch(url, { method: 'POST', signal, ...init });
    if (!reply.ok) throw refusedWith(reply.status);
    return readAs(shape, await reply.json());
  } catch (error) {
    if (error instanceof Refused) throw error;
    // The name says enough, such as TimeoutError. The message can quote the reply.
    throw new Refused('failed', error instanceof Error ? error.name : 'unknown');
  }
}

/** Both services say 402 when the credits are used up, and then nothing works until somebody adds more. */
const NO_CREDITS = 402;

export const refusedWith = (status: number): Refused =>
  new Refused(status === NO_CREDITS ? 'resting' : 'failed', `status ${status}`);

export function readAs<T extends z.ZodType>(shape: T, value: unknown): z.infer<T> {
  const read = shape.safeParse(value);
  if (!read.success) throw new Refused('failed', 'unexpected reply');
  return read.data;
}

export const asJson = (headers: Record<string, string>, body: object): RequestInit => ({
  headers: { ...headers, 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export function toBase64(file: ArrayBuffer): string {
  const bytes = new Uint8Array(file);
  let text = '';
  // All at once would be more arguments than a function takes.
  for (let at = 0; at < bytes.length; at += 8192)
    text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return btoa(text);
}

export const fromBase64 = (text: string): ArrayBuffer =>
  Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer;
