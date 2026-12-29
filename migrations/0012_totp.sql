CREATE TABLE tenant_security (tenant_id TEXT PRIMARY KEY REFERENCES tenants(tenant_id), totp_required INTEGER NOT NULL DEFAULT 0);
CREATE TABLE totp_credentials (user_id TEXT PRIMARY KEY REFERENCES users(user_id), encrypted_secret TEXT NOT NULL);
CREATE TABLE totp_recovery_codes (user_id TEXT NOT NULL REFERENCES users(user_id), code_hash TEXT NOT NULL, used_at TEXT, PRIMARY KEY (user_id, code_hash));
CREATE TABLE totp_challenges (challenge_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(user_id), challenge_step TEXT NOT NULL, encrypted_secret TEXT, created_at TEXT NOT NULL, used_at TEXT, enrollment_code_accepted_at TEXT);
CREATE TABLE totp_used_steps (user_id TEXT NOT NULL REFERENCES users(user_id), time_step INTEGER NOT NULL, PRIMARY KEY (user_id, time_step));
CREATE TABLE totp_attempts (user_id TEXT NOT NULL REFERENCES users(user_id), attempted_at TEXT NOT NULL);
CREATE TABLE totp_enrollment_codes (user_id TEXT PRIMARY KEY REFERENCES users(user_id), tenant_id TEXT NOT NULL REFERENCES tenants(tenant_id), code_hash TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT);
