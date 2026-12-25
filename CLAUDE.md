# Bolbo

Read `README.md` first for what the app does and which models it uses. Then `docs/decisions.md` for how it is built, `docs/contracts.md` before touching a format, an address or a table, and `docs/design.md` before changing how anything looks, moves or reads.

## Rules

- This repo is public. Never commit or print keys, `.env`, or anyone's voice recording.
- Call Sarvam and OpenRouter from the server only. The browser must never receive a key.
- Web app only, including the PWA. This is a hackathon demo, so choose the simplest thing that works.
- Viewers never have to talk back.
- No religious stories, pictures or music.
- Never draw a real person.
- When the app gains a run, test or deploy command, add it to `README.md` in the same change.

## Where things go

- `web/` runs in the browser, `worker/` on Cloudflare, `shared/` in both, `stories/` holds one folder per story. "Where to look" in `docs/decisions.md` names the file for each kind of change.
- `web` and `worker` never import each other. `web/stage/` imports only `shared/` and `stories/`.
- The design thread owns `web/stage/`, `web/design/`, each story's `stage-N.json`, pictures and music. The build thread owns the rest. Only the build thread changes `package.json`, `shared/` or migrations.
- Pull request titles start with `design:`, `build:` or `both:`.
- Use Cloudflare's `cf` command, not `wrangler`. Only touch Cloudflare things whose names start with `bolbo`.
- Merging to `main` puts it live. Migrations only add tables or columns.
- Paid calls happen only in `worker/paid/`, after the cost is reserved.

## Learned from testing the real services

- Saaras takes at most 30 seconds per request. Send pieces under 29 seconds, and pass the story's names as key terms, or it gets them wrong.
- Sarvam 105B fails when asked for word positions. Split the speech into sentences in code, and ask only for one named scene per sentence.
- Ask for the object in the teller's answer in a separate request. When nothing was named, a combined request produced blank output until the token limit.
- Keep two fallbacks for scene matching: `sarvam-105b-conversations`, then key words.
- Draw objects as plain, bold shapes. In the puppet style people couldn't recognise them.
