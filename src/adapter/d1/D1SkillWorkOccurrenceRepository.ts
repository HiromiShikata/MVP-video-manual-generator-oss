import type { TenantId, UserId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { SkillWorkOccurrenceRepository } from "../../domain/skill/SkillWorkOccurrenceRepository";
import type { SkillWorkOccurrence } from "../../domain/skill/skillOccurrences";
import {
	chunk,
	type D1SkillDatabase,
	maximumBoundParameterCount,
} from "./D1SkillDatabase";

type SkillWorkOccurrenceRow = {
	work_id: string;
	recording_id: string;
	worker_user_id: string;
	start_offset_seconds: number;
	end_offset_seconds: number;
	work_analysis_id: string;
	analyzed_at: string;
	started_at: string | null;
};

const mapSkillWorkOccurrence = (
	row: SkillWorkOccurrenceRow,
): SkillWorkOccurrence => ({
	workId: row.work_id,
	recordingId: row.recording_id,
	workerUserId: row.worker_user_id as UserId,
	startOffsetSeconds: row.start_offset_seconds,
	endOffsetSeconds: row.end_offset_seconds,
	workAnalysisId: row.work_analysis_id,
	workAnalyzedAt: row.analyzed_at as UtcIso8601,
	recordingStartedAt:
		row.started_at === null ? undefined : (row.started_at as UtcIso8601),
});

export class D1SkillWorkOccurrenceRepository
	implements SkillWorkOccurrenceRepository
{
	constructor(private readonly database: D1SkillDatabase) {}

	async listSkillWorkOccurrences(input: {
		tenantId: TenantId;
		workIds: string[];
	}): Promise<SkillWorkOccurrence[]> {
		const occurrences: SkillWorkOccurrence[] = [];
		for (const workIdChunk of chunk(
			input.workIds,
			maximumBoundParameterCount - 1,
		)) {
			const placeholders = workIdChunk.map(() => "?").join(", ");
			const result = await this.database
				.prepare(
					`SELECT wo.work_id, wo.recording_id, wo.worker_user_id, wo.start_offset_seconds, wo.end_offset_seconds, w.work_analysis_id, wa.analyzed_at, r.started_at FROM work_occurrences wo JOIN works w ON w.work_id = wo.work_id JOIN work_analyses wa ON wa.work_analysis_id = w.work_analysis_id LEFT JOIN recordings r ON r.recording_id = wo.recording_id WHERE wa.tenant_id = ? AND wo.work_id IN (${placeholders}) ORDER BY wo.recording_id, wo.start_offset_seconds, wo.work_id`,
				)
				.bind(input.tenantId, ...workIdChunk)
				.all<SkillWorkOccurrenceRow>();
			occurrences.push(...result.results.map(mapSkillWorkOccurrence));
		}
		return occurrences;
	}

	async listSkillWorkOccurrencesByTenant(input: {
		tenantId: TenantId;
	}): Promise<SkillWorkOccurrence[]> {
		const result = await this.database
			.prepare(
				"SELECT wo.work_id, wo.recording_id, wo.worker_user_id, wo.start_offset_seconds, wo.end_offset_seconds, w.work_analysis_id, wa.analyzed_at, r.started_at FROM work_occurrences wo JOIN works w ON w.work_id = wo.work_id JOIN work_analyses wa ON wa.work_analysis_id = w.work_analysis_id LEFT JOIN recordings r ON r.recording_id = wo.recording_id WHERE wa.tenant_id = ? ORDER BY wo.recording_id, wo.start_offset_seconds, wo.work_id",
			)
			.bind(input.tenantId)
			.all<SkillWorkOccurrenceRow>();
		return result.results.map(mapSkillWorkOccurrence);
	}
}
