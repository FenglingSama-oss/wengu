CREATE TABLE learning_points (
  owner TEXT NOT NULL,
  point_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  dimension TEXT NOT NULL CHECK (dimension IN ('知识点','能力')),
  name TEXT NOT NULL,
  PRIMARY KEY (owner, point_id),
  UNIQUE (owner, subject, dimension, name)
);
--> statement-breakpoint
CREATE TABLE learning_references (
  owner TEXT NOT NULL,
  source_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  seq_no INTEGER,
  topic TEXT NOT NULL,
  basis TEXT NOT NULL,
  review_on TEXT,
  points_json TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (owner, source_id)
);
--> statement-breakpoint
CREATE TABLE learning_events (
  owner TEXT NOT NULL,
  event_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('小马','独立记录')),
  source_id TEXT,
  source_type TEXT NOT NULL,
  context_label TEXT NOT NULL,
  context_id TEXT NOT NULL,
  result TEXT NOT NULL,
  attempt_key TEXT NOT NULL,
  marks_json TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (owner, event_id)
);
--> statement-breakpoint
CREATE INDEX learning_events_recent ON learning_events(owner,subject,observed_at);
