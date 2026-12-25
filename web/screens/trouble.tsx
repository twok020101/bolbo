import type { ComponentChildren } from 'preact';
import { Notice } from '../design/parts/notice.tsx';
import { useLang } from '../session.ts';
import type { Missing } from '../tellings.ts';
import { words } from '../words.ts';

/** Why a telling isn't here, or why a tap did nothing. */
export function Trouble({ why, children }: { why: Missing; children?: ComponentChildren }) {
  const { trouble, watch } = words[useLang()];
  const [what, now] = why === 'reported' ? watch.reported : trouble[why];
  return (
    // Nothing here goes on by itself when the connection is back, so they have to try again.
    <Notice what={what} now={why === 'offline' ? trouble.failed[1] : now}>
      {children}
    </Notice>
  );
}
