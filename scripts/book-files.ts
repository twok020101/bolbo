// Reads and writes the files of a whole book in stories/<id>/, for scripts/add-book.ts and scripts/prepare-book.ts.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Block, Book, Chapter } from '../shared/book.ts';
import type { Cue, Person } from '../shared/story.ts';
import type { Ready } from '../worker/make/prepare.ts';

const folderOf = (id: string) => `stories/${id}`;
const read = <T>(path: string): T | undefined =>
  existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;

export const readBook = (id: string) => read<Book>(`${folderOf(id)}/book.json`);
export const readPeople = (id: string) => read<Person[]>(`${folderOf(id)}/people.json`) ?? [];
export const readCue = (id: string, n: number) => read<Cue>(`${folderOf(id)}/cue-${n}.json`);
export const readBlocks = (id: string, chapter: number): Block[] =>
  read<Chapter>(`${folderOf(id)}/chapter-${chapter}.json`)?.blocks ?? [];

/** One chapter and one section on each line, so that a change is easy to see. */
export function writeBook({ chapters, sections, ...about }: Book): void {
  const lines = (items: object[]) => items.map((item) => `    ${JSON.stringify(item)}`).join(',\n');
  const top = JSON.stringify(about, null, 2).slice(0, -2);
  const path = `${folderOf(about.id)}/book.json`;
  const json = `${top},\n  "chapters": [\n${lines(chapters)}\n  ],\n  "sections": [\n${lines(sections)}\n  ]\n}\n`;
  writeFileSync(path, json);
  tidy([path]);
}

/** What people need to tell these sections. */
export function writeReady(id: string, people: Person[], ready: Ready[]): void {
  const files: [name: string, content: object][] = ready.flatMap(({ n, cue, stage }) => [
    [`cue-${n}`, cue],
    [`stage-${n}`, stage],
  ]);
  if (people.length > 0) files.push(['people', people]);
  const paths = files.map(([name, content]) => {
    const path = `${folderOf(id)}/${name}.json`;
    writeFileSync(path, JSON.stringify(content, null, 2));
    return path;
  });
  if (paths.length > 0) tidy(paths);
}

const tidy = (paths: string[]) => execFileSync('npx', ['biome', 'format', '--write', ...paths]);
