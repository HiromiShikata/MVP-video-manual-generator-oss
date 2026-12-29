CREATE TABLE password_reset_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(user_id), expires_at TEXT NOT NULL, used_at TEXT);
CREATE TABLE password_reset_requests (email_hash TEXT NOT NULL, requested_at TEXT NOT NULL);
CREATE INDEX password_reset_requests_email_hash_requested_at ON password_reset_requests (email_hash, requested_at);
CREATE TABLE operator_error_digests (error_kind TEXT NOT NULL, utc_day TEXT NOT NULL, occurrence_count INTEGER NOT NULL, first_occurred_at TEXT NOT NULL, last_occurred_at TEXT NOT NULL, sent_at TEXT, PRIMARY KEY (error_kind, utc_day));
