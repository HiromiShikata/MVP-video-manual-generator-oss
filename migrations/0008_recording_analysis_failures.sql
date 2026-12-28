CREATE TABLE recording_analysis_failures (
  tenant_id TEXT NOT NULL,
  work_analysis_id TEXT NOT NULL,
  recording_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  PRIMARY KEY (work_analysis_id, recording_id)
);
