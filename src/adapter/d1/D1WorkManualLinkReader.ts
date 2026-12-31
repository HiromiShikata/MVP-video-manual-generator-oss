import type { TenantId } from "../../domain/shared/ids";
import type { WorkManualLink } from "../../usecase/workNote/workNoteUseCases";
import type { D1Database } from "./D1Database";

type Row = Record<string, unknown>;

// manuals.work_id has no foreign key, so a manual is found by its work id in the
// same tenant's works. A draft is found by its work id and tenant.
export class D1WorkManualLinkReader {
	constructor(private readonly database: D1Database) {}

	async listWorkManualLinks(input: {
		tenantId: TenantId;
		workIds: string[];
	}): Promise<WorkManualLink[]> {
		if (input.workIds.length === 0) return [];
		const placeholders = input.workIds.map(() => "?").join(", ");
		const manuals = await this.database
			.prepare(
				`SELECT work_id, manual_id FROM manuals WHERE work_id IN (${placeholders})`,
			)
			.bind(...input.workIds)
			.all<Row>();
		const drafts = await this.database
			.prepare(
				`SELECT manual_draft_id, work_id FROM manual_drafts WHERE tenant_id = ? AND work_id IN (${placeholders}) ORDER BY created_at, manual_draft_id`,
			)
			.bind(input.tenantId, ...input.workIds)
			.all<Row>();
		const manualIdByWorkId = new Map(
			manuals.results.map((row) => [
				row.work_id as string,
				row.manual_id as string,
			]),
		);
		const latestDraftIdByWorkId = new Map<string, string>();
		for (const row of drafts.results)
			latestDraftIdByWorkId.set(
				row.work_id as string,
				row.manual_draft_id as string,
			);
		return input.workIds.map((workId) => ({
			workId,
			manualId: manualIdByWorkId.get(workId) ?? null,
			manualDraftId: latestDraftIdByWorkId.get(workId) ?? null,
		}));
	}
}
