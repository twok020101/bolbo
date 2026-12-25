import type { Line, Word } from '../../shared/telling.ts';

/** Turns the scenes that were matched into a video that is good to watch. */

/** Seconds that a scene gets when the scenes simply follow the story. */
const EACH_SCENE = 4;

/** As many scenes, in story order, as fit into `secs`. `told` is always one of them. */
function scenesThatFit(scenes: string[], secs: number, most = scenes.length, told = ''): string[] {
  const count = Math.max(1, Math.min(scenes.length, most, Math.floor(secs / EACH_SCENE)));
  const first = Math.min(Math.max(0, scenes.indexOf(told)), scenes.length - count);
  return scenes.slice(first, first + count);
}

/** A voice without captions: the scenes in story order, with one empty word for each. */
export function withoutWords(scenes: string[], end: number): { words: Word[]; lines: Line[] } {
  const shown = scenesThatFit(scenes, end);
  const each = end / shown.length;
  return {
    words: shown.map((_, i) => ({ w: '', s: i * each, e: (i + 1) * each })),
    lines: shown.map((scene, i) => ({ from: i, to: i, scene })),
  };
}

/** A scene shorter than this is gone before anyone has looked at it. In seconds. */
const SHORTEST = 1.8;
/** Away and back again needs a little longer, or it flickers. */
const SHORTEST_VISIT = 3.5;
/** So does the first one: nobody has met the puppets yet. */
const SHORTEST_OPENING = 3.5;

/** `lines` has a scene for each sentence. `end` is when the telling stops, in seconds. */
export function watchable(lines: Line[], words: Word[], scenes: string[], end: number): Line[] {
  const told = new Set(lines.map(({ scene }) => scene));
  // One scene from start to end is a still picture, and usually a sign that the match went wrong.
  const matched = told.size > 1 ? lines : inStoryOrder(lines, words, scenes, end);
  return steady(settled(joinSame(matched), words), words, end);
}

/** Opens on the second scene when the first is too short, which is often an introduction that was matched wrong. */
function settled(lines: Line[], words: Word[]): Line[] {
  const [first, second, third] = lines;
  // With only two scenes there would be none left to change to.
  if (!first || !second || !third || startOf(second, words) >= SHORTEST_OPENING) return lines;
  return [{ ...first, scene: second.scene }, ...lines.slice(1)];
}

function inStoryOrder(lines: Line[], words: Word[], scenes: string[], end: number): Line[] {
  const shown = scenesThatFit(scenes, end, lines.length, lines[0]?.scene);
  return lines.map((line) => {
    const middle = (startOf(line, words) + (words[line.to]?.e ?? end)) / 2;
    const turn = Math.min(shown.length - 1, Math.floor((middle / end) * shown.length));
    return { ...line, scene: shown[turn] ?? line.scene };
  });
}

const startOf = (line: Line, words: Word[]) => (line.from === 0 ? 0 : (words[line.from]?.s ?? 0));

/** Gives scenes that are too short to the shorter neighbour, the shortest scene first. */
function steady(lines: Line[], words: Word[], end: number): Line[] {
  const joined = joinSame(lines);
  if (joined.length < 2) return joined;
  /** In seconds. Infinite for a line that isn't there, so that it is never the shorter one. */
  const secs = (i: number) => {
    const line = joined[i];
    const next = joined[i + 1];
    return line ? (next ? startOf(next, words) : end) - startOf(line, words) : Infinity;
  };
  let shortest = -1;
  for (const i of joined.keys()) {
    const isVisit = i > 0 && joined[i - 1]?.scene === joined[i + 1]?.scene;
    if (secs(i) < (isVisit ? SHORTEST_VISIT : SHORTEST) && secs(i) < secs(shortest)) shortest = i;
  }
  const neighbour = joined[secs(shortest - 1) <= secs(shortest + 1) ? shortest - 1 : shortest + 1];
  if (shortest < 0 || !neighbour) return joined;
  const merged = joined.map((line, i) => (i === shortest ? { ...line, scene: neighbour.scene } : line));
  return steady(merged, words, end);
}

function joinSame(lines: Line[]): Line[] {
  const joined: Line[] = [];
  for (const line of lines) {
    const last = joined.at(-1);
    if (last?.scene === line.scene) last.to = line.to;
    else joined.push({ ...line });
  }
  return joined;
}
