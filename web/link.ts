import { useState } from 'preact/hooks';
import { toPath } from './route.ts';
import { useLang } from './session.ts';
import { words } from './words.ts';

/**
 * Hands a link to WhatsApp, or to whatever else this phone offers. Call it inside a tap.
 * Where that doesn't exist the link is copied, and where that is refused the screen has to show it.
 */
async function sendLink(url: string, text: string): Promise<'handed over' | 'copied' | 'refused'> {
  if ('share' in navigator) {
    try {
      await navigator.share({ text, url });
      return 'handed over';
    } catch (error) {
      // They closed the list of apps again, which is an answer too.
      if (error instanceof DOMException && error.name === 'AbortError') return 'handed over';
    }
  }
  return navigator.clipboard.writeText(url).then(
    () => 'copied',
    () => 'refused',
  );
}

/** Sends a family link. `note` is what they have to know or do now, if anything. */
export function useFamilyLink() {
  const text = words[useLang()].family;
  const [note, setNote] = useState<string>();
  const send = async (token: string) => {
    // The token follows a #, so it never reaches a server's log.
    const url = location.origin + toPath({ at: 'invite', token });
    const how = await sendLink(url, text.message);
    if (how === 'handed over') setNote(undefined);
    else setNote(how === 'copied' ? text.copied : url);
  };
  return { note, setNote, send };
}
