CREATE TABLE recordings (
	recording_id TEXT PRIMARY KEY,
	recorder_user_id TEXT NOT NULL,
	started_at TEXT NOT NULL,
	stopped_at TEXT,
	recording_status TEXT NOT NULL
);

CREATE TABLE recording_segments (
	recording_id TEXT NOT NULL,
	segment_sequence_number INTEGER NOT NULL,
	segment_byte_size INTEGER NOT NULL,
	received_at TEXT NOT NULL,
	PRIMARY KEY (recording_id, segment_sequence_number)
);

CREATE UNIQUE INDEX recordings_one_active_per_user
	ON recordings (recorder_user_id)
	WHERE recording_status = 'recording';
