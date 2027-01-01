-- Incremental lookup of names only. No changes to the learning history.
CREATE INDEX learning_point_names ON learning_points(owner, subject, dimension);
--> statement-breakpoint
CREATE TABLE learning_name_aliases (
  owner TEXT NOT NULL,
  alias_id TEXT NOT NULL,
  point_id TEXT NOT NULL,
  PRIMARY KEY (owner, alias_id),
  FOREIGN KEY (owner, point_id) REFERENCES learning_points(owner, point_id)
);
