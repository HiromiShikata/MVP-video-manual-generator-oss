import type { D1Like } from "./D1Like";
export type TenantObjectIds = { recordingIds: string[]; manualIds: string[] };
export type TenantDataDeleter = {
	listTenantObjectIds(tenantId: string): Promise<TenantObjectIds>;
	deleteTenantDataAndRecordDeletion(
		tenantId: string,
		deletedAt: string,
	): Promise<void>;
};
const statements = [
	"DELETE FROM sharing_messages WHERE work_sharing_session_id IN (SELECT work_sharing_session_id FROM work_sharing_sessions WHERE work_sharing_request_id IN (SELECT work_sharing_request_id FROM work_sharing_requests WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?))))",
	"DELETE FROM work_sharing_sessions WHERE work_sharing_request_id IN (SELECT work_sharing_request_id FROM work_sharing_requests WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?)))",
	"DELETE FROM work_sharing_requests WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?))",
	"DELETE FROM video_edit_instructions WHERE manual_id IN (SELECT manual_id FROM manuals WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?)))",
	"DELETE FROM manual_feedbacks WHERE manual_id IN (SELECT manual_id FROM manuals WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?)))",
	"DELETE FROM manual_versions WHERE manual_id IN (SELECT manual_id FROM manuals WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?)))",
	"DELETE FROM manuals WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?))",
	"DELETE FROM work_occurrences WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?))",
	"DELETE FROM work_user_statistics WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?))",
	"DELETE FROM manual_generation_failures WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?))",
	"DELETE FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?)",
	"DELETE FROM recording_segments WHERE recording_id IN (SELECT recording_id FROM recordings WHERE recorder_user_id IN (SELECT user_id FROM users WHERE tenant_id = ?))",
	"DELETE FROM recordings WHERE recorder_user_id IN (SELECT user_id FROM users WHERE tenant_id = ?)",
	"DELETE FROM recording_analysis_failures WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?)",
	"DELETE FROM role_permissions WHERE role_id IN (SELECT role_id FROM roles WHERE tenant_id = ?)",
	"DELETE FROM user_roles WHERE user_id IN (SELECT user_id FROM users WHERE tenant_id = ?)",
	"DELETE FROM user_organization_positions WHERE user_id IN (SELECT user_id FROM users WHERE tenant_id = ?)",
	"DELETE FROM sessions WHERE user_id IN (SELECT user_id FROM users WHERE tenant_id = ?)",
	"DELETE FROM usage_counts WHERE user_id IN (SELECT user_id FROM users WHERE tenant_id = ?)",
	"DELETE FROM users WHERE tenant_id = ?",
	"DELETE FROM organizations WHERE tenant_id = ?",
	"DELETE FROM positions WHERE tenant_id = ?",
	"DELETE FROM roles WHERE tenant_id = ?",
	"DELETE FROM work_analyses WHERE tenant_id = ?",
	"DELETE FROM tenant_contracts WHERE tenant_id = ?",
	"DELETE FROM tenants WHERE tenant_id = ?",
];
export type D1BatchDatabase = {
	batch(statements: unknown[]): Promise<unknown>;
};
export const createD1TenantDataDeleter = (
	db: D1Like & D1BatchDatabase,
): TenantDataDeleter => ({
	listTenantObjectIds: async (tenantId) => {
		const recordings = await db
			.prepare(
				"SELECT recording_id FROM recordings WHERE recorder_user_id IN (SELECT user_id FROM users WHERE tenant_id = ?)",
			)
			.bind(tenantId)
			.all<{ recording_id: string }>();
		const manuals = await db
			.prepare(
				"SELECT manual_id FROM manuals WHERE work_id IN (SELECT work_id FROM works WHERE work_analysis_id IN (SELECT work_analysis_id FROM work_analyses WHERE tenant_id = ?))",
			)
			.bind(tenantId)
			.all<{ manual_id: string }>();
		return {
			recordingIds: recordings.results.map((row) => row.recording_id),
			manualIds: manuals.results.map((row) => row.manual_id),
		};
	},
	deleteTenantDataAndRecordDeletion: async (tenantId, deletedAt) => {
		await db.batch([
			...statements.map((statement) => db.prepare(statement).bind(tenantId)),
			db
				.prepare(
					"INSERT INTO tenant_deletions (tenant_id, deleted_at) VALUES (?, ?)",
				)
				.bind(tenantId, deletedAt),
		]);
	},
});
