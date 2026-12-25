// Makes the music that plays under a story's videos, for about $0.04. Listen to it before you commit it.
// Run it on the owner's computer only: npm run make-music bade-bhai-sahab
//
// Then make it ready with ffmpeg:
// 1. Even out its loudness, or it seems to drop in and out under a voice:
//      -af volume=-6dB,adeclip,highpass=f=110,acompressor=threshold=-30dB:ratio=4:attack=30:release=500:detection=rms
//    Then bring it to about -16 LUFS, with peaks under -2 dB.
// 2. Cut it to whole bars plus 2 seconds, because its end plays together with its start for that long (OVERLAP in
//    web/stage/music.ts). At 80 beats a minute a bar takes 3 seconds, so 9 bars are 29 seconds: -t 29 -b:a 96k
import { existsSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

const PROMPT = [
  'Gentle instrumental background music for an Indian shadow puppet show of an old, warm and funny short story.',
  'Plucked santoor and a soft esraj, light hand percussion played with fingertips, warm and a little playful.',
  'Slow, 80 beats per minute, the same mood and loudness from start to end, so that it can loop under a voice.',
  'No singing, no speech, no hymn or devotional tune, no sudden sounds.',
].join(' ');

const Piece = z.object({
  choices: z.array(
    z.object({ delta: z.object({ audio: z.object({ data: z.string() }).partial().nullish() }) }),
  ),
});

function stop(why: string): never {
  console.error(why);
  process.exit(1);
}

const [story] = process.argv.slice(2);
if (!story || !existsSync(`stories/${story}/story.json`))
  stop('Which story? Give the name of its folder in stories/.');
const key = process.env.OPENROUTER_API_KEY;
if (!key) stop('OPENROUTER_API_KEY is not set.');

const reply = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    model: 'google/lyria-3-clip-preview',
    messages: [{ role: 'user', content: PROMPT }],
    modalities: ['text', 'audio'],
    audio: { format: 'mp3' },
    stream: true,
  }),
  signal: AbortSignal.timeout(120_000),
});
if (!reply.ok) stop(`OpenRouter answered ${reply.status}: ${await reply.text()}`);

// Sound arrives in pieces, one on each line that starts with "data: ".
const pieces = (await reply.text())
  .split('\n')
  .filter((line) => line.startsWith('data: {'))
  .map((line) => Piece.safeParse(JSON.parse(line.slice('data: '.length))).data?.choices[0]?.delta.audio?.data)
  .filter((data) => data !== undefined);
const music = Buffer.concat(pieces.map((data) => Buffer.from(data, 'base64')));

const isMp3 =
  music.subarray(0, 3).toString('latin1') === 'ID3' || (music[0] === 0xff && (music[1] ?? 0) >= 0xe0);
if (!isMp3) stop(`That was ${music.length} bytes, but not an MP3.`);
writeFileSync(`stories/${story}/music.mp3`, music);
console.log(`Saved stories/${story}/music.mp3, ${Math.round(music.length / 1000)} KB.`);
