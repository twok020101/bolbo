import type { Look } from '../../shared/telling.ts';
import { readJson, writeJson } from '../files.ts';
import { PRICE, paid, type Work } from '../paid/index.ts';
import { chances } from '../paid/sarvam.ts';
import { howItFeels, howTheyAre } from '../prompts.ts';
import { orNull } from '../refused.ts';
import { type Brothers, type Feelings, moodOf, sizeOf } from './mood.ts';

/** Asks Prism how a telling feels, once, and saves the chances of a yes. Null when it failed. */
async function ask<Name extends 'feelings' | 'brothers'>(work: Work, name: Name, text: string) {
  const { env, telling } = work;
  const questions: Record<string, string> = { feelings: howItFeels, brothers: howTheyAre }[name];
  return paid(work, {
    name,
    price: PRICE.ask,
    saved: () => readJson(env.MEDIA, telling.id, name),
    run: async (ticket) => {
      const found = await chances(ticket, { telling: text }, questions);
      const byName = Object.fromEntries(Object.keys(questions).map((id, i) => [id, found[i] ?? 0]));
      await writeJson(env.MEDIA, telling.id, name, byName as Feelings & Brothers);
      return byName as Feelings & Brothers;
    },
  }).catch(orNull);
}

/** What the teller makes of the two brothers. */
export const askBrothers = (work: Work, text: string): Promise<Brothers | null> =>
  ask(work, 'brothers', text);

export const PLAIN: Look = { mood: 'plain', size: {} };

/** How the stage looks for this telling. The teller's own puppets are drawn beside it, in cast.ts. */
export async function lookOf(work: Work, text: string): Promise<Look> {
  if (!text) return PLAIN;
  const isAboutBrothers = work.telling.story === 'bade-bhai-sahab';
  const [feelings, brothers] = await Promise.all([
    ask(work, 'feelings', text),
    isAboutBrothers ? askBrothers(work, text) : null,
  ]);
  const size = brothers ? sizeOf(brothers) : undefined;
  return {
    mood: feelings ? moodOf(feelings, size === 'towering') : 'plain',
    size: size ? { elder: size } : {},
  };
}
