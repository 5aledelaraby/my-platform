-- Verified customer reviews (ADR 0024): one per belt per delivered order, checked against the order's phone, shown on
-- the site only after the owner approves it. One statement per line so the owner can paste them into the D1 console
-- one by one, in both databases (vicuna-db and vicuna-db-staging), before the code that uses them goes out.
CREATE TABLE reviews (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, product_id TEXT NOT NULL, rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL CHECK (length(body) BETWEEN 10 AND 600), name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 40), status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')), created_at TEXT NOT NULL, decided_at TEXT, UNIQUE (order_id, product_id));
CREATE INDEX reviews_by_product ON reviews (product_id, status, created_at);
