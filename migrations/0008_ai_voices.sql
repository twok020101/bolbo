-- Which of Sarvam's voices an AI storyteller speaks with, so that they can speak other languages too. NULL for people.
ALTER TABLE people ADD COLUMN voice TEXT CHECK (length(voice) BETWEEN 1 AND 60);
