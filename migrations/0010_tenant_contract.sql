CREATE TABLE tenant_contracts (
 tenant_id TEXT PRIMARY KEY REFERENCES tenants(tenant_id),
 status TEXT NOT NULL CHECK (status IN ('beforePayment','active','cancellationRequested','suspendedForPayment','ended')),
 paid_period_end TEXT NULL,
 ended_at TEXT NULL,
 updated_at TEXT NOT NULL
);
CREATE TABLE tenant_deletions (tenant_id TEXT PRIMARY KEY, deleted_at TEXT NOT NULL);
