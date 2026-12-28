CREATE TABLE manuals (
  manual_id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL UNIQUE,
  voice_reuse_allowed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE manual_versions (
  manual_id TEXT NOT NULL REFERENCES manuals (manual_id),
  manual_version_number INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  artifact_kinds TEXT NOT NULL,
  PRIMARY KEY (manual_id, manual_version_number)
);

CREATE TABLE manual_feedbacks (
  manual_id TEXT NOT NULL,
  manual_version_number INTEGER NOT NULL,
  author_user_id TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  feedback_text TEXT NOT NULL,
  FOREIGN KEY (manual_id, manual_version_number) REFERENCES manual_versions (manual_id, manual_version_number)
);

CREATE TABLE video_edit_instructions (
  manual_id TEXT NOT NULL,
  manual_version_number INTEGER NOT NULL,
  edit_action TEXT NOT NULL CHECK (edit_action IN ('cut', 'blackout')),
  start_offset_seconds REAL NOT NULL,
  end_offset_seconds REAL NOT NULL,
  applied_at TEXT,
  FOREIGN KEY (manual_id, manual_version_number) REFERENCES manual_versions (manual_id, manual_version_number)
);
