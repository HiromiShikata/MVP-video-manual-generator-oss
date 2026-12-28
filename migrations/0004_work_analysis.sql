CREATE TABLE work_analyses (
  work_analysis_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  analyzed_at TEXT NOT NULL,
  analyzed_recording_day_count INTEGER NOT NULL CHECK (analyzed_recording_day_count >= 3)
);

CREATE TABLE works (
  work_id TEXT PRIMARY KEY NOT NULL,
  work_analysis_id TEXT NOT NULL REFERENCES work_analyses (work_analysis_id),
  work_name TEXT NOT NULL,
  daily_occurrence_count REAL NOT NULL,
  daily_time_spent_seconds REAL NOT NULL
);

CREATE TABLE work_occurrences (
  work_id TEXT NOT NULL REFERENCES works (work_id),
  recording_id TEXT NOT NULL,
  worker_user_id TEXT NOT NULL,
  start_offset_seconds REAL NOT NULL CHECK (start_offset_seconds >= 0),
  end_offset_seconds REAL NOT NULL,
  PRIMARY KEY (work_id, recording_id, start_offset_seconds),
  CHECK (end_offset_seconds > start_offset_seconds)
);

CREATE TABLE work_user_statistics (
  work_id TEXT NOT NULL REFERENCES works (work_id),
  worker_user_id TEXT NOT NULL,
  daily_occurrence_count REAL NOT NULL,
  daily_time_spent_seconds REAL NOT NULL,
  working_time_share_percent REAL NOT NULL,
  PRIMARY KEY (work_id, worker_user_id)
);

CREATE INDEX work_sharing_requests_recipient_idx ON work_sharing_requests (recipient_user_id, delivered_at);
