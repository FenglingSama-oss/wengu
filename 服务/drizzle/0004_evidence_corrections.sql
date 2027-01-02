-- Audit history is separate from observations and the desktop snapshot.
CREATE TABLE wengu_evidence_corrections (
  owner TEXT NOT NULL,
  event_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  action TEXT NOT NULL CHECK (action IN ('correct','undo')),
  reason TEXT NOT NULL,
  before_json TEXT NOT NULL,
  after_json TEXT NOT NULL,
  write_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner,event_id,revision)
);
