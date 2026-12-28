import type { ComponentChild } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Book } from '../../../shared/book.ts';
import { consentWords } from '../../../shared/consent.ts';
import { agreeToSend, isSent } from '../../book/sent.ts';
import {
  agree,
  agreeToPhotos,
  agreeToRead,
  agreeToTalk,
  hasAgreed,
  hasAgreedToPhotos,
  hasAgreedToRead,
  hasAgreedToTalk,
  useLang,
} from '../../session.ts';
import { words } from '../../words.ts';
import { Button, Pair } from './buttons.tsx';
import './consent.css';

export type Consent = {
  /**
   * Runs the action at once when they have agreed before, otherwise in the tap that agrees: a phone opens its
   * microphone only inside a tap.
   */
  first: (action: () => void) => void;
  /** Show it on the screen. */
  sheet: ComponentChild;
};

/** Asks once, before anyone talks or types. */
export function useConsent(): Consent {
  const lang = useLang();
  return useYes({ has: hasAgreed, give: agree, lines: [consentWords[lang]], ...words[lang].tell.agree });
}

/** Asks once, before anyone talks with someone from a book. */
export function useTalkConsent(): Consent {
  const { meet, tell } = words[useLang()];
  return useYes({ has: hasAgreedToTalk, give: agreeToTalk, lines: [meet.agree], ...tell.agree });
}

/** Asks once, before someone reads a page aloud. */
export function useReadConsent(): Consent {
  const { read, tell } = words[useLang()];
  return useYes({ has: hasAgreedToRead, give: agreeToRead, lines: [read.agree], ...tell.agree });
}

/** Asks once, before photos of pages leave this phone. */
export function usePhotoConsent(): Consent {
  return useYes({ has: hasAgreedToPhotos, give: agreeToPhotos, ...words[useLang()].paper.agree });
}

/** Asks once for each book of their own, before its text leaves this phone. The shelf's own books are never asked for. */
export function useSendConsent(book: Book): Consent {
  return useYes({
    has: () => isSent(book),
    give: () => agreeToSend(book),
    ...words[useLang()].read.send,
  });
}

type Asks = {
  has: () => boolean;
  give: () => void;
  first: string;
  lines: string[];
  yes: string;
  no: string;
};

function useYes({ has, give, ...asks }: Asks): Consent {
  const [waiting, setWaiting] = useState<() => void>();
  const close = () => setWaiting(undefined);
  return {
    first: (action) => (has() ? action() : setWaiting(() => action)),
    sheet: waiting && (
      <Sheet
        {...asks}
        onNo={close}
        onYes={() => {
          give();
          close();
          waiting();
        }}
      />
    ),
  };
}

type SheetProps = Omit<Asks, 'has' | 'give'> & { onYes: () => void; onNo: () => void };

function Sheet({ first, lines, yes, no, onYes, onNo }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    // It would focus its first button and scroll there. With large text that hides what they agree to.
    title.current?.focus();
  }, []);
  return (
    <dialog class="b-consent" ref={dialog} aria-labelledby="consent" onClose={onNo}>
      <h2 id="consent" tabIndex={-1} ref={title}>
        {first}
      </h2>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <Pair>
        <Button onClick={onYes}>{yes}</Button>
        <Button onClick={onNo}>{no}</Button>
      </Pair>
    </dialog>
  );
}
