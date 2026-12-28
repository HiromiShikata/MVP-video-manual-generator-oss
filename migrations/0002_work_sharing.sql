CREATE TABLE work_sharing_requests (
	work_sharing_request_id TEXT PRIMARY KEY,
	recipient_user_id TEXT NOT NULL,
	work_id TEXT NOT NULL,
	delivered_at TEXT NOT NULL,
	estimated_required_minutes INTEGER NOT NULL,
	request_status TEXT NOT NULL
);
CREATE TABLE work_sharing_sessions (
	work_sharing_session_id TEXT PRIMARY KEY,
	work_sharing_request_id TEXT NOT NULL UNIQUE,
	sharing_mode TEXT NOT NULL,
	sharing_method TEXT NOT NULL,
	started_at TEXT NOT NULL,
	ended_at TEXT,
	FOREIGN KEY (work_sharing_request_id) REFERENCES work_sharing_requests(work_sharing_request_id)
);
CREATE TABLE sharing_messages (
	work_sharing_session_id TEXT NOT NULL,
	speaker TEXT NOT NULL,
	message_text TEXT NOT NULL,
	spoken_at TEXT NOT NULL,
	FOREIGN KEY (work_sharing_session_id) REFERENCES work_sharing_sessions(work_sharing_session_id)
);
