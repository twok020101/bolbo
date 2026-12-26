-- A storyteller of ours: a script told by a Sarvam voice. The screens say so wherever their name is. NULL for people.
ALTER TABLE people ADD COLUMN ai TEXT CHECK (length(ai) BETWEEN 1 AND 40);
CREATE UNIQUE INDEX people_ai ON people (ai) WHERE ai IS NOT NULL;
