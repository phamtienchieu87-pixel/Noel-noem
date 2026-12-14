CREATE TABLE trees (
  slug TEXT PRIMARY KEY,
  owner_name TEXT NOT NULL,
  owner_token_hash TEXT NOT NULL,
  theme TEXT NOT NULL,
  unlock_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE wishes (
  id TEXT PRIMARY KEY,
  tree_slug TEXT NOT NULL REFERENCES trees(slug),
  sender_name TEXT NOT NULL,
  ornament_type TEXT NOT NULL,
  message TEXT NOT NULL,
  slot INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  client_nonce TEXT,
  UNIQUE(tree_slug, client_nonce),
  UNIQUE(tree_slug, slot)
);
--> statement-breakpoint
CREATE INDEX wishes_by_tree ON wishes(tree_slug, slot);
