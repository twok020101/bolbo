-- For what one person has already tapped: the feed asks for it every time it opens.
CREATE INDEX taps_person ON taps (person_id, telling_id);
