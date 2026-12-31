-- Works registered by a user without any recording. A recording-analysis work
-- keeps its own row in works, which requires a work_analysis_id, so these works
-- are stored separately.
CREATE TABLE user_registered_works (
  work_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  work_name TEXT NOT NULL CHECK (trim(work_name) <> ''),
  registered_by_user_id TEXT NOT NULL REFERENCES users (user_id),
  registered_at TEXT NOT NULL
);

CREATE INDEX user_registered_works_tenant_idx ON user_registered_works (tenant_id);

-- work_id has no foreign key on purpose: a note may describe either a works row
-- (recording analysis) or a user_registered_works row.
CREATE TABLE work_notes (
  work_note_id TEXT PRIMARY KEY NOT NULL,
  work_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  author_user_id TEXT NOT NULL REFERENCES users (user_id),
  input_kind TEXT NOT NULL CHECK (input_kind IN ('text', 'voice')),
  note_text TEXT NOT NULL CHECK (trim(note_text) <> ''),
  created_at TEXT NOT NULL
);

CREATE INDEX work_notes_work_idx ON work_notes (tenant_id, work_id, created_at);
