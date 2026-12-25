const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export const sha256 = (text: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
export const hashed = async (text: string) => hex(new Uint8Array(await sha256(text)));

export const randomToken = (bytes: number) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
