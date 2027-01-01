-- A manual draft is written by AI from work notes and stays visible only to
-- its creator until it is published. Publishing creates a manual version and
-- records the work notes that version cites.
CREATE TABLE manual_drafts (
  manual_draft_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  work_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL REFERENCES users (user_id),
  created_at TEXT NOT NULL,
  published_at TEXT,
  published_manual_id TEXT,
  published_manual_version_number INTEGER,
  prerequisites TEXT NOT NULL,
  completion_criteria TEXT NOT NULL,
  CHECK ((published_at IS NULL) = (published_manual_id IS NULL)),
  CHECK ((published_manual_id IS NULL) = (published_manual_version_number IS NULL))
);

CREATE INDEX manual_drafts_by_work ON manual_drafts (tenant_id, work_id, created_at);
CREATE UNIQUE INDEX manual_drafts_by_published_manual_version
  ON manual_drafts (published_manual_id, published_manual_version_number);

CREATE TABLE manual_draft_steps (
  manual_draft_id TEXT NOT NULL REFERENCES manual_drafts (manual_draft_id),
  step_number INTEGER NOT NULL,
  step_title TEXT NOT NULL CHECK (trim(step_title) <> ''),
  step_body TEXT NOT NULL CHECK (trim(step_body) <> ''),
  PRIMARY KEY (manual_draft_id, step_number)
);

-- work_note_id has no foreign key on purpose: the same table records the notes
-- cited by a draft step, and a note row is owned by work_notes.
CREATE TABLE manual_draft_step_work_notes (
  manual_draft_id TEXT NOT NULL,
  step_number INTEGER NOT NULL,
  work_note_id TEXT NOT NULL,
  PRIMARY KEY (manual_draft_id, step_number, work_note_id),
  FOREIGN KEY (manual_draft_id, step_number) REFERENCES manual_draft_steps (manual_draft_id, step_number)
);

-- Notes cited by a published manual version, used to show the source of each version.
CREATE TABLE manual_version_work_notes (
  manual_id TEXT NOT NULL,
  manual_version_number INTEGER NOT NULL,
  work_note_id TEXT NOT NULL,
  PRIMARY KEY (manual_id, manual_version_number, work_note_id),
  FOREIGN KEY (manual_id, manual_version_number) REFERENCES manual_versions (manual_id, manual_version_number)
);
