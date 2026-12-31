CREATE TABLE inquiries (
  inquiry_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  inquiry_text TEXT NOT NULL,
  asked_by_user_id TEXT NOT NULL REFERENCES users (user_id),
  asked_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('aiDraftCreated', 'needsPersonReply', 'replyApproved'))
);
CREATE INDEX inquiries_by_tenant_and_asked_at ON inquiries (tenant_id, asked_at);

CREATE TABLE inquiry_reply_drafts (
  inquiry_reply_draft_id TEXT PRIMARY KEY NOT NULL,
  inquiry_id TEXT NOT NULL REFERENCES inquiries (inquiry_id),
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  author_kind TEXT NOT NULL CHECK (author_kind IN ('ai', 'person')),
  author_user_id TEXT REFERENCES users (user_id),
  reply_text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  approved_by_user_id TEXT REFERENCES users (user_id),
  CHECK ((author_kind = 'person') = (author_user_id IS NOT NULL))
);
CREATE INDEX inquiry_reply_drafts_by_inquiry ON inquiry_reply_drafts (tenant_id, inquiry_id);

CREATE TABLE inquiry_reply_draft_manual_steps (
  inquiry_reply_draft_id TEXT NOT NULL REFERENCES inquiry_reply_drafts (inquiry_reply_draft_id),
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  manual_id TEXT NOT NULL,
  manual_version_number INTEGER NOT NULL,
  step_number INTEGER NOT NULL,
  PRIMARY KEY (inquiry_reply_draft_id, manual_id, manual_version_number, step_number),
  FOREIGN KEY (manual_id, manual_version_number) REFERENCES manual_versions (manual_id, manual_version_number)
);
