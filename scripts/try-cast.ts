// Tries whether a story that nobody prepared can get its own puppets: asks Sarvam who is in it, and draws the first two
// over the brothers' sheets of poses. Run it on the owner's computer only, about 2 cents:
//   node --env-file=../.env scripts/try-cast.ts <folder> stories/kabuliwala/part-1.json
import { readFileSync } from 'node:fs';
import type { Part } from '../shared/story.ts';
import { ask, MODELS } from '../worker/paid/sarvam.ts';
import { someoneElse, whoIsInIt } from '../worker/prompts.ts';
import { drawSheet, resultsIn, sarvam, sheets, spent } from './looks.ts';

const [folder, story] = process.argv.slice(2);
if (!folder || !story) throw new Error('Name a folder for the results and a part of a story.');
const { once, onceJson } = resultsIn(folder);
const { text } = JSON.parse(readFileSync(story, 'utf8')) as Part;
/** As an uploaded book has it: the bare text, without the meanings of its hard words. */
const bare = text.en.join('\n').replaceAll(/\{([^|}]*)\|[^}]*\}/g, '$1');

const { characters } = await onceJson('who.json', () => ask(sarvam(), MODELS[0], whoIsInIt(bare)));
for (const someone of characters) console.log(JSON.stringify(someone));
const [elder, boy] = sheets();
const drawn = characters.slice(0, 2).map((someone, i) => {
  const sheet = someone.body === 'child' ? boy : elder;
  return once(`${i + 1}.${sheet.id}.png`, () => drawSheet(sheet, someoneElse(sheet, someone)));
});
for (const result of await Promise.allSettled(drawn)) {
  if (result.status === 'rejected') console.log(`  ${result.reason}`);
}
console.log(spent());
