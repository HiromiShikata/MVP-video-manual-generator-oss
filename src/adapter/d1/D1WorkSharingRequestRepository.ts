import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingRequestRepository } from "../../usecase/sharing/sharingPorts";
import type { D1Like } from "./D1Like";

type WorkSharingRequestRow = {
	work_sharing_request_id: string;
	recipient_user_id: string;
	work_id: string;
	delivered_at: string;
	estimated_required_minutes: number;
	request_status: WorkSharingRequest["requestStatus"];
};
const map = (row: WorkSharingRequestRow): WorkSharingRequest => ({
	workSharingRequestId: row.work_sharing_request_id,
	recipientUserId: row.recipient_user_id,
	workId: row.work_id,
	deliveredAt: row.delivered_at,
	estimatedRequiredMinutes: row.estimated_required_minutes,
	requestStatus: row.request_status,
});
export class D1WorkSharingRequestRepository
	implements WorkSharingRequestRepository
{
	constructor(private readonly db: D1Like) {}
	async findWorkSharingRequestById(input: {
		workSharingRequestId: string;
	}): Promise<WorkSharingRequest | null> {
		const row = await this.db
			.prepare(
				"SELECT work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status FROM work_sharing_requests WHERE work_sharing_request_id = ?",
			)
			.bind(input.workSharingRequestId)
			.first<WorkSharingRequestRow>();
		return row === null ? null : map(row);
	}
	async listWorkSharingRequestsByRecipientUserId(input: {
		recipientUserId: string;
	}): Promise<WorkSharingRequest[]> {
		const result = await this.db
			.prepare(
				"SELECT work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status FROM work_sharing_requests WHERE recipient_user_id = ? ORDER BY delivered_at DESC",
			)
			.bind(input.recipientUserId)
			.all<WorkSharingRequestRow>();
		return result.results.map(map);
	}
	async saveWorkSharingRequest(request: WorkSharingRequest): Promise<void> {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO work_sharing_requests (work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind(
				request.workSharingRequestId,
				request.recipientUserId,
				request.workId,
				request.deliveredAt,
				request.estimatedRequiredMinutes,
				request.requestStatus,
			)
			.run();
	}
}
