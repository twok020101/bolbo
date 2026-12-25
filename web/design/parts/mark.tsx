import { useEffect, useRef } from 'preact/hooks';
import { still } from '../../stage/motion.ts';

/** The name, as in brand/bolbo-wordmark.svg. Its two b's are faces: they say "bol", "bo". */

const FACE = 'M10 10A6 6 0 0 1 22 10V21.03A22 22 0 1 1 36 60H16A6 6 0 0 1 10 54Z';
const RING = 'M22 16A22 22 0 1 1 22 60A22 22 0 1 1 22 16ZM22 29A9 9 0 1 0 22 47A9 9 0 1 0 22 29Z';

/** How far each mouth is open. */
const AT_REST = 12;
const SHUT = 6;
/** One syllable, in seconds. */
const SYLLABLE = 0.34;

/** A b with its mouth `open`. */
function face(open: number): string {
  const lip = (34.5 + open * 1.333).toFixed(1);
  return `${FACE}M26.5 34.5Q26.5 32 29 32H47Q49.5 32 49.5 34.5C49.5 ${lip} 26.5 ${lip} 26.5 34.5Z`;
}

/** The mouth of b number `i`, `t` seconds after it began to talk: shut just before its syllable, then wide. */
function mouth(i: number, t: number): number {
  const into = t / SYLLABLE - i;
  if (into > 0 && into < 1) return 3 + 15 * Math.sin(into * Math.PI);
  return into > -0.3 && into <= 0 ? SHUT : AT_REST;
}

export function Mark({ talking }: { talking: boolean }) {
  const faces = [useRef<SVGPathElement>(null), useRef<SVGPathElement>(null)];

  useEffect(() => {
    if (!talking || still()) return;
    let frame = 0;
    let began: number | undefined;
    const say = (now: number) => {
      began ??= now;
      const t = (now - began) / 1000;
      for (const [i, path] of faces.entries()) path.current?.setAttribute('d', face(mouth(i, t)));
      if (t < 2 * SYLLABLE + 0.1) frame = requestAnimationFrame(say);
    };
    frame = requestAnimationFrame(say);
    return () => cancelAnimationFrame(frame);
  }, [talking]);

  return (
    <svg
      class="b-mark"
      viewBox="-2 2 218 60"
      fill="currentColor"
      fill-rule="evenodd"
      role="img"
      aria-label="Bolbo"
    >
      <path ref={faces[0]} transform="translate(-10)" d={face(AT_REST)} />
      <path transform="translate(52)" d={RING} />
      <path d="M100 10A6 6 0 0 1 112 10V54A6 6 0 0 1 100 54Z" />
      <path ref={faces[1]} transform="translate(108)" d={face(AT_REST)} />
      <path transform="translate(170)" d={RING} />
    </svg>
  );
}
