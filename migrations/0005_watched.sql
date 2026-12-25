-- How far each person got in a telling that everyone may see. One row for each of the two, never a history.
CREATE TABLE watched (
  telling_id TEXT NOT NULL REFERENCES tellings(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  heard INTEGER NOT NULL,                              -- in milliseconds, the furthest they got
  followed INTEGER NOT NULL DEFAULT 0,                 -- 1 when they followed its teller from here
  at INTEGER NOT NULL,                                 -- the first time
  PRIMARY KEY (telling_id, person_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX watched_person ON watched (person_id, telling_id);

-- Whoever liked one before this was counted has watched some of it.
INSERT INTO watched (telling_id, person_id, heard, at)
  SELECT x.telling_id, x.person_id, max(3000, t.ms/2), x.created_at FROM taps x JOIN tellings t ON t.id=x.telling_id
  WHERE x.kind='heart' AND t.ms IS NOT NULL;
