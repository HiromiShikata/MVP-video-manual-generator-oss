import type {
	SkillId,
	SkillSharingRequestId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { SkillSharingRequest } from "../../domain/skill/SkillSharingRequest";
import type {
	SkillSharingRequestFilter,
	SkillSharingRequestRepository,
	SkillSharingRequestStoreResult,
} from "../../domain/skill/SkillSharingRequestRepository";
import type { D1SkillDatabase } from "./D1SkillDatabase";

type SkillSharingRequestRow = {
	skill_sharing_request_id: string;
	skill_id: string;
	requester_user_id: string;
	recipient_user_id: string;
	requested_at: string;
	request_status: SkillSharingRequest["requestStatus"];
};

const requestStatusExpression = `CASE WHEN EXISTS (
	SELECT 1 FROM work_sharing_sessions ws
	WHERE ws.work_sharing_request_id = skill_sharing_requests.work_sharing_request_id AND ws.ended_at IS NOT NULL
) THEN 'answered' ELSE 'unanswered' END`;

const mapSkillSharingRequest = (
	row: SkillSharingRequestRow,
): SkillSharingRequest => ({
	skillSharingRequestId: row.skill_sharing_request_id as SkillSharingRequestId,
	skillId: row.skill_id as SkillId,
	requesterUserId: row.requester_user_id as UserId,
	recipientUserId: row.recipient_user_id as UserId,
	requestedAt: row.requested_at as UtcIso8601,
	requestStatus: row.request_status,
});

const selectColumns = `SELECT skill_sharing_request_id, skill_id, requester_user_id, recipient_user_id, requested_at, ${requestStatusExpression} AS request_status FROM skill_sharing_requests`;

export class D1SkillSharingRequestRepository
	implements SkillSharingRequestRepository
{
	constructor(private readonly database: D1SkillDatabase) {}

	async storeSkillSharingRequestWithWorkSharingRequest(input: {
		tenantId: TenantId;
		request: SkillSharingRequest;
		workSharingRequest: WorkSharingRequest;
	}): Promise<SkillSharingRequestStoreResult> {
		const { tenantId, request, workSharingRequest } = input;
		await this.database.batch([
			this.database
				.prepare(
					`INSERT INTO work_sharing_requests (work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status)
					SELECT ?, ?, ?, ?, ?, ?`,
				)
				.bind(
					workSharingRequest.workSharingRequestId,
					workSharingRequest.recipientUserId,
					workSharingRequest.workId,
					workSharingRequest.deliveredAt,
					workSharingRequest.estimatedRequiredMinutes,
					workSharingRequest.requestStatus,
				),
			this.database
				.prepare(
					`INSERT INTO skill_sharing_requests (skill_sharing_request_id, tenant_id, skill_id, requester_user_id, recipient_user_id, requested_at, work_sharing_request_id)
					SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (
						SELECT 1 FROM skill_sharing_requests s
						WHERE s.tenant_id = ? AND s.skill_id = ? AND s.recipient_user_id = ?
							AND NOT EXISTS (
								SELECT 1 FROM work_sharing_sessions ws
								WHERE ws.work_sharing_request_id = s.work_sharing_request_id AND ws.ended_at IS NOT NULL
							)
					)`,
				)
				.bind(
					request.skillSharingRequestId,
					tenantId,
					request.skillId,
					request.requesterUserId,
					request.recipientUserId,
					request.requestedAt,
					workSharingRequest.workSharingRequestId,
					tenantId,
					request.skillId,
					request.recipientUserId,
				),
			this.database
				.prepare(
					"DELETE FROM work_sharing_requests WHERE work_sharing_request_id = ? AND NOT EXISTS (SELECT 1 FROM skill_sharing_requests WHERE work_sharing_request_id = ?)",
				)
				.bind(
					workSharingRequest.workSharingRequestId,
					workSharingRequest.workSharingRequestId,
				),
		]);
		const stored = await this.database
			.prepare(
				"SELECT skill_sharing_request_id FROM skill_sharing_requests WHERE skill_sharing_request_id = ?",
			)
			.bind(request.skillSharingRequestId)
			.first<{ skill_sharing_request_id: string }>();
		return stored === null
			? { status: "duplicateUnansweredRequest" }
			: { status: "created" };
	}

	async findSkillSharingRequestById(input: {
		tenantId: TenantId;
		skillSharingRequestId: SkillSharingRequestId;
	}): Promise<SkillSharingRequest | null> {
		const row = await this.database
			.prepare(
				`${selectColumns} WHERE tenant_id = ? AND skill_sharing_request_id = ?`,
			)
			.bind(input.tenantId, input.skillSharingRequestId)
			.first<SkillSharingRequestRow>();
		return row === null ? null : mapSkillSharingRequest(row);
	}

	async listSkillSharingRequests(input: {
		tenantId: TenantId;
		filter: SkillSharingRequestFilter;
	}): Promise<SkillSharingRequest[]> {
		const conditions = ["tenant_id = ?"];
		const values: unknown[] = [input.tenantId];
		if (input.filter.skillId !== undefined) {
			conditions.push("skill_id = ?");
			values.push(input.filter.skillId);
		}
		if (input.filter.recipientUserId !== undefined) {
			conditions.push("recipient_user_id = ?");
			values.push(input.filter.recipientUserId);
		}
		if (input.filter.requestStatus !== undefined) {
			conditions.push(`${requestStatusExpression} = ?`);
			values.push(input.filter.requestStatus);
		}
		const result = await this.database
			.prepare(
				`${selectColumns} WHERE ${conditions.join(" AND ")} ORDER BY requested_at, skill_sharing_request_id`,
			)
			.bind(...values)
			.all<SkillSharingRequestRow>();
		return result.results.map(mapSkillSharingRequest);
	}

	async listSkillSharingRequestsByTenant(input: {
		tenantId: TenantId;
	}): Promise<SkillSharingRequest[]> {
		const result = await this.database
			.prepare(
				`${selectColumns} WHERE tenant_id = ? ORDER BY requested_at, skill_sharing_request_id`,
			)
			.bind(input.tenantId)
			.all<SkillSharingRequestRow>();
		return result.results.map(mapSkillSharingRequest);
	}
}
