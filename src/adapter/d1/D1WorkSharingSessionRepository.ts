import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import {
	WorkSharingRequestAlreadyHasSessionError,
	type WorkSharingSessionRepository,
} from "../../usecase/sharing/sharingPorts";
import type { D1Like } from "./D1Like";

type WorkSharingSessionRow = {
	work_sharing_session_id: string;
	work_sharing_request_id: string;
	sharing_mode: WorkSharingSession["sharingMode"];
	sharing_method: WorkSharingSession["sharingMethod"];
	started_at: string;
	ended_at: string | null;
};
const map = (row: WorkSharingSessionRow): WorkSharingSession => ({
	workSharingSessionId: row.work_sharing_session_id,
	workSharingRequestId: row.work_sharing_request_id,
	sharingMode: row.sharing_mode,
	sharingMethod: row.sharing_method,
	startedAt: row.started_at,
	endedAt: row.ended_at,
});
export class D1WorkSharingSessionRepository
	implements WorkSharingSessionRepository
{
	constructor(private readonly db: D1Like) {}
	async findWorkSharingSessionById(input: {
		workSharingSessionId: string;
	}): Promise<WorkSharingSession | null> {
		const row = await this.db
			.prepare(
				"SELECT work_sharing_session_id, work_sharing_request_id, sharing_mode, sharing_method, started_at, ended_at FROM work_sharing_sessions WHERE work_sharing_session_id = ?",
			)
			.bind(input.workSharingSessionId)
			.first<WorkSharingSessionRow>();
		return row === null ? null : map(row);
	}
	async findWorkSharingSessionByWorkSharingRequestId(input: {
		workSharingRequestId: string;
	}): Promise<WorkSharingSession | null> {
		const row = await this.db
			.prepare(
				"SELECT work_sharing_session_id, work_sharing_request_id, sharing_mode, sharing_method, started_at, ended_at FROM work_sharing_sessions WHERE work_sharing_request_id = ?",
			)
			.bind(input.workSharingRequestId)
			.first<WorkSharingSessionRow>();
		return row === null ? null : map(row);
	}
	async saveWorkSharingSession(session: WorkSharingSession): Promise<void> {
		try {
			await this.db
				.prepare(
					"INSERT INTO work_sharing_sessions (work_sharing_session_id, work_sharing_request_id, sharing_mode, sharing_method, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(work_sharing_session_id) DO UPDATE SET work_sharing_request_id = excluded.work_sharing_request_id, sharing_mode = excluded.sharing_mode, sharing_method = excluded.sharing_method, started_at = excluded.started_at, ended_at = excluded.ended_at",
				)
				.bind(
					session.workSharingSessionId,
					session.workSharingRequestId,
					session.sharingMode,
					session.sharingMethod,
					session.startedAt,
					session.endedAt,
				)
				.run();
		} catch (error) {
			if (
				error instanceof Error &&
				error.message.includes(
					"UNIQUE constraint failed: work_sharing_sessions.work_sharing_request_id",
				)
			)
				throw new WorkSharingRequestAlreadyHasSessionError();
			throw error;
		}
	}
	async deleteWorkSharingSession(input: {
		workSharingSessionId: string;
	}): Promise<void> {
		await this.db
			.prepare(
				"DELETE FROM work_sharing_sessions WHERE work_sharing_session_id = ?",
			)
			.bind(input.workSharingSessionId)
			.run();
	}
}
