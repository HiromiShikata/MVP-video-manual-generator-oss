CREATE TABLE audit_log_entries (
  audit_log_entry_id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(tenant_id),
  actor_user_id TEXT,
  operation TEXT NOT NULL,
  target_kind TEXT,
  target_id TEXT,
  result TEXT NOT NULL CHECK (result IN ('succeeded', 'failed')),
  occurred_at TEXT NOT NULL,
  client_ip_address TEXT
);
CREATE INDEX audit_log_entries_tenant_occurred_at ON audit_log_entries (tenant_id, occurred_at);
UPDATE roles SET permission_codes = json_insert(permission_codes, '$[#]', 'viewAuditLog') WHERE role_kind = 'tenantAdministrator' AND NOT EXISTS (SELECT 1 FROM json_each(roles.permission_codes) WHERE json_each.value = 'viewAuditLog');
