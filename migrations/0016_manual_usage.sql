CREATE TABLE manual_usages (
  manual_usage_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (tenant_id),
  manual_id TEXT NOT NULL,
  manual_version_number INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (user_id),
  used_at TEXT NOT NULL,
  usage_result TEXT NOT NULL CHECK (usage_result IN ('completed', 'stuck')),
  stuck_step_number INTEGER,
  FOREIGN KEY (manual_id, manual_version_number) REFERENCES manual_versions (manual_id, manual_version_number),
  CHECK (
    (usage_result = 'completed' AND stuck_step_number IS NULL)
    OR (usage_result = 'stuck' AND stuck_step_number IS NOT NULL)
  )
);
CREATE INDEX manual_usages_by_manual ON manual_usages (tenant_id, manual_id, manual_version_number, stuck_step_number);
CREATE INDEX manual_usages_by_user ON manual_usages (tenant_id, user_id, used_at);
