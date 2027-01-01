-- One timestamp per action and owner. No question content or simulated
-- responses. Existing observations, progress and names remain unchanged.
CREATE TABLE wengu_activity (
  owner TEXT NOT NULL,
  action TEXT NOT NULL,
  at_ms INTEGER NOT NULL,
  count_value INTEGER NOT NULL,
  PRIMARY KEY (owner, action)
);
