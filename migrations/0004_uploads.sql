-- Books that people uploaded. Their text is never here: it is in R2 under b/<book id>/, and only its owner can open it.
CREATE TABLE books (
  id TEXT PRIMARY KEY,                                 -- 'u_' and 128 random bits
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  author TEXT NOT NULL CHECK (length(author) <= 200),  -- '' if the file didn't say
  lang TEXT NOT NULL, words INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'sending' CHECK (state IN ('sending','waiting','approved','refused')),
  gone INTEGER NOT NULL DEFAULT 0,                     -- deleted. The title stays while there are videos of it
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX books_person ON books (person_id);

-- 1 for a telling that passed its own check, and is 'held' only until the owner approves its book.
ALTER TABLE tellings ADD COLUMN waits INTEGER NOT NULL DEFAULT 0;

-- Rs 20 a day and Rs 100 in all, for what is made from uploaded books. 0003_books.sql took it from public tellings.
INSERT INTO pots (id, enabled, day_cap, total_cap)
  SELECT 'sarvam:uploads', max(enabled), 2000, 10000 FROM pots;
