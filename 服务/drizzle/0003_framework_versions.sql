-- Append-only per-account framework snapshots. Version zero is bundled, not inserted.
CREATE TABLE wengu_framework_versions (
  owner TEXT NOT NULL,
  subject TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  snapshot TEXT NOT NULL,
  summary TEXT NOT NULL,
  request_tag TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner,subject,revision)
);