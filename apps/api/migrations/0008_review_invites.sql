-- One-time review links (ADR 0024, update 2026-12-06): the owner makes one in the admin for a customer who bought before
-- the site (her order is not in this database) and sends it to her; she writes her own review with it, once. The label is
-- the owner's own note on who it is for and is never shown on the site. One statement, to paste into the D1 console of
-- both databases (vicuna-db and vicuna-db-staging) before the code that uses it goes out.
CREATE TABLE review_invites (token TEXT PRIMARY KEY, label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60), product_id TEXT, created_at TEXT NOT NULL, used_at TEXT, review_id TEXT);
