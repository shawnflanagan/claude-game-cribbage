CREATE TABLE tables (
  host TEXT PRIMARY KEY NOT NULL,
  guest TEXT UNIQUE,
  invite TEXT UNIQUE,
  revision INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  seen0 INTEGER NOT NULL,
  seen1 INTEGER NOT NULL DEFAULT 0,
  closed INTEGER,
  game TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX tables_queue ON tables (created, seen0) WHERE invite IS NULL AND guest IS NULL AND closed IS NULL;
--> statement-breakpoint
CREATE INDEX tables_expiry ON tables (updated);
