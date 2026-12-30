CREATE TABLE skills (
  skill_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  normalized_skill_name TEXT NOT NULL,
  skill_name TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL REFERENCES users (user_id),
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, normalized_skill_name)
);

CREATE TABLE skill_works (
  skill_id TEXT NOT NULL REFERENCES skills (skill_id),
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  work_id TEXT NOT NULL REFERENCES works (work_id),
  link_status TEXT NOT NULL CHECK (link_status IN ('linked', 'excluded')),
  PRIMARY KEY (skill_id, work_id)
);
CREATE INDEX skill_works_by_work ON skill_works (work_id);

CREATE TABLE skill_assessments (
  skill_assessment_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  skill_id TEXT NOT NULL REFERENCES skills (skill_id),
  assessed_user_id TEXT NOT NULL REFERENCES users (user_id),
  assessor_user_id TEXT NOT NULL REFERENCES users (user_id),
  assessment_kind TEXT NOT NULL CHECK (assessment_kind IN ('selfReport', 'supervisorConfirmation')),
  skill_level INTEGER NOT NULL CHECK (skill_level BETWEEN 1 AND 4),
  comment_text TEXT NOT NULL,
  assessed_at TEXT NOT NULL
);
CREATE INDEX skill_assessments_by_skill_and_person ON skill_assessments (skill_id, assessed_user_id, assessed_at);

CREATE TABLE manual_readings (
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  manual_id TEXT NOT NULL,
  manual_version_number INTEGER NOT NULL,
  reader_user_id TEXT NOT NULL REFERENCES users (user_id),
  completed_at TEXT NOT NULL,
  PRIMARY KEY (manual_id, manual_version_number, reader_user_id),
  FOREIGN KEY (manual_id, manual_version_number) REFERENCES manual_versions (manual_id, manual_version_number)
);
CREATE INDEX manual_readings_by_reader ON manual_readings (tenant_id, reader_user_id);

CREATE TABLE manual_questions (
  manual_question_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  manual_id TEXT NOT NULL,
  manual_version_number INTEGER NOT NULL,
  step_number INTEGER NOT NULL,
  asked_by_user_id TEXT NOT NULL REFERENCES users (user_id),
  question_text TEXT NOT NULL,
  asked_at TEXT NOT NULL,
  answered_by_user_id TEXT REFERENCES users (user_id),
  answer_text TEXT,
  answered_at TEXT,
  FOREIGN KEY (manual_id, manual_version_number) REFERENCES manual_versions (manual_id, manual_version_number),
  CHECK (
    (answered_by_user_id IS NULL AND answer_text IS NULL AND answered_at IS NULL)
    OR (answered_by_user_id IS NOT NULL AND answer_text IS NOT NULL AND answered_at IS NOT NULL)
  )
);
CREATE INDEX manual_questions_by_manual ON manual_questions (tenant_id, manual_id, manual_version_number, step_number);
CREATE INDEX manual_questions_by_answer_state ON manual_questions (tenant_id, answered_at);

CREATE TABLE skill_sharing_requests (
  skill_sharing_request_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  skill_id TEXT NOT NULL REFERENCES skills (skill_id),
  requester_user_id TEXT NOT NULL REFERENCES users (user_id),
  recipient_user_id TEXT NOT NULL REFERENCES users (user_id),
  requested_at TEXT NOT NULL,
  work_sharing_request_id TEXT NOT NULL UNIQUE REFERENCES work_sharing_requests (work_sharing_request_id)
);
CREATE INDEX skill_sharing_requests_by_recipient ON skill_sharing_requests (tenant_id, recipient_user_id);
CREATE INDEX skill_sharing_requests_by_skill_and_recipient ON skill_sharing_requests (skill_id, recipient_user_id);

UPDATE roles SET permission_codes = json_insert(permission_codes, '$[#]', 'manageProficiency')
  WHERE role_kind IN ('superUser', 'tenantAdministrator')
    AND NOT EXISTS (SELECT 1 FROM json_each(roles.permission_codes) WHERE value = 'manageProficiency');
UPDATE roles SET permission_codes = json_insert(permission_codes, '$[#]', 'exportProficiency')
  WHERE role_kind IN ('superUser', 'tenantAdministrator')
    AND NOT EXISTS (SELECT 1 FROM json_each(roles.permission_codes) WHERE value = 'exportProficiency');
INSERT OR IGNORE INTO role_permissions (role_id, permission_code)
  SELECT role_id, 'manageProficiency' FROM roles WHERE role_kind IN ('superUser', 'tenantAdministrator');
INSERT OR IGNORE INTO role_permissions (role_id, permission_code)
  SELECT role_id, 'exportProficiency' FROM roles WHERE role_kind IN ('superUser', 'tenantAdministrator');
