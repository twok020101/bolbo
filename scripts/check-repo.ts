// Refuses to let a key or a person's voice into this public repo.
// `node scripts/check-repo.ts` looks at every tracked file, `--staged` only at what is about to be committed.
import { execFileSync } from 'node:child_process';

const staged = process.argv.includes('--staged');
const git = (...args: string[]) => execFileSync('git', args, { maxBuffer: 64_000_000 });

const list = staged
  ? git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z')
  : git('ls-files', '-z');

const secretFile = /(^|\/)(\.env(?!\.example$)[^/]*|\.dev\.vars[^/]*|[^/]+\.(pem|p12|key))$/i;
const voiceFile = /\.(mp3|wav|webm|ogg|opus|m4a|mp4|aac|flac)$/i;
// Music and computer voices. A new sound file has to be added here by hand.
const allowedSound = /^(stories\/[^/]+\/music\.mp3|shared\/sample-voice\.mp3|web\/stage\/silence\.mp3)$/;
const key =
  /\bsk_[a-z0-9_-]{16,}|\bsk-or-v1-[a-f0-9]{20,}|\bgh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/;
const filledKey = /^(SARVAM_API_KEY|OPENROUTER_API_KEY|ADMIN_KEY|JUDGE_CODE|CLOUDFLARE_API_TOKEN)=.+/m;

const wrong: string[] = [];
for (const file of list.toString().split('\0').filter(Boolean)) {
  if (secretFile.test(file)) wrong.push(`${file}: a file that holds keys`);
  else if (voiceFile.test(file) && !allowedSound.test(file)) wrong.push(`${file}: a sound file`);
  else {
    const text = git('show', `:${file}`).toString('latin1');
    if (key.test(text) || filledKey.test(text)) wrong.push(`${file}: looks like it has a key in it`);
  }
}

if (wrong.length) {
  // Name the file only. Never print what was found.
  console.error(`Not allowed in this repo:\n  ${wrong.join('\n  ')}`);
  process.exit(1);
}
