-- Nothing anyone said is stored here. Words, timings, voices and pictures are files in R2 under t/<telling id>/.
CREATE TABLE people (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,                     -- SHA-256 of the cookie
  name TEXT CHECK (length(name) BETWEEN 1 AND 24),     -- NULL until they share
  family_token TEXT UNIQUE,                            -- 128 random bits, returned only to this person
  pot TEXT NOT NULL DEFAULT 'public' CHECK (pot IN ('public','judge','testing')),
  day TEXT NOT NULL DEFAULT '', made INTEGER NOT NULL DEFAULT 0,   -- tellings started today; survives Delete
  created_at INTEGER NOT NULL
) STRICT;
CREATE TABLE members (                                 -- who has opened whose family link
  teller_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (teller_id, person_id), CHECK (teller_id <> person_id)
) STRICT, WITHOUT ROWID;
CREATE TABLE tellings (                                -- tellings, and family answers to them
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,   -- whose voice
  reply_to TEXT REFERENCES tellings(id) ON DELETE CASCADE,           -- set = a family answer
  space_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,    -- whose family may see it
  story TEXT NOT NULL, part INTEGER NOT NULL,
  consent INTEGER NOT NULL CHECK (consent > 0),        -- version of the words they agreed to
  audience TEXT NOT NULL DEFAULT 'me' CHECK (audience IN ('me','family','everyone')),
  review TEXT NOT NULL DEFAULT 'held' CHECK (review IN ('held','passed','approved','removed')),
  ms INTEGER,                                          -- length of the final voice; NULL = not finished
  created_at INTEGER NOT NULL, shared_at INTEGER,
  public INTEGER NOT NULL GENERATED ALWAYS AS (audience='everyone' AND review IN ('passed','approved')) VIRTUAL,
  CHECK (reply_to IS NULL OR audience <> 'everyone'),  -- a family answer can never be public
  CHECK (reply_to IS NOT NULL OR space_id = person_id),
  CHECK (audience = 'me' OR (ms IS NOT NULL AND shared_at IS NOT NULL))
) STRICT;
CREATE INDEX tellings_feed ON tellings (public, part, shared_at);
CREATE INDEX tellings_person ON tellings (person_id, story, part);
CREATE UNIQUE INDEX tellings_reply ON tellings (reply_to, person_id);  -- one answer each
CREATE TABLE taps (                                    -- kind: heart, ask, report
  telling_id TEXT NOT NULL REFERENCES tellings(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (telling_id, kind, person_id)
) STRICT, WITHOUT ROWID;
CREATE TABLE follows (
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  teller_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (person_id, teller_id), CHECK (person_id <> teller_id)
) STRICT, WITHOUT ROWID;
CREATE TABLE jobs (                                    -- one row per paid step, e.g. 'piece:0:codemix'
  telling_id TEXT NOT NULL REFERENCES tellings(id) ON DELETE CASCADE,
  step TEXT NOT NULL, lease INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 1, done INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (telling_id, step)
) STRICT, WITHOUT ROWID;
CREATE TABLE pots (                                    -- 'sarvam:public' in paise, 'draw:judge' in cents
  id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1,
  day TEXT NOT NULL DEFAULT '', day_used INTEGER NOT NULL DEFAULT 0, day_cap INTEGER NOT NULL,
  total_used INTEGER NOT NULL DEFAULT 0, total_cap INTEGER NOT NULL
) STRICT;

-- The most each pot may spend. Change these on the admin page. Sarvam is in paise, pictures are in cents.
INSERT INTO pots (id, day_cap, total_cap) VALUES
  ('sarvam:testing', 15000, 15000),
  ('sarvam:judge', 10000, 25000),
  ('sarvam:public', 5000, 50000),
  ('draw:testing', 50, 50),
  ('draw:judge', 50, 100),
  ('draw:public', 50, 300);
