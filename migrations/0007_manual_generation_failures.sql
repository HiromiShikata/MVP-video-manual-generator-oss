CREATE TABLE manual_generation_failures (
  failure_id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL,
  trigger TEXT NOT NULL CHECK (trigger IN ('manualCreate', 'sharingEnd', 'feedback')),
  reason TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE INDEX manual_generation_failures_work_id_occurred_at
  ON manual_generation_failures (work_id, occurred_at);
