import type { ManualUsage } from "../../domain/manual/ManualUsage";
import type { ManualUsageRepository } from "../../domain/manual/ManualUsageRepository";
import type {
	ManualId,
	ManualUsageId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { D1Database } from "./D1Database";

type ManualUsageRow = {
	manual_usage_id: string;
	tenant_id: string;
	manual_id: string;
	manual_version_number: number;
	user_id: string;
	used_at: string;
	usage_result: "completed" | "stuck";
	stuck_step_number: number | null;
};

const mapManualUsage = (row: ManualUsageRow): ManualUsage => {
	const base = {
		manualUsageId: row.manual_usage_id as ManualUsageId,
		tenantId: row.tenant_id as TenantId,
		manualId: row.manual_id as ManualId,
		manualVersionNumber: row.manual_version_number,
		userId: row.user_id as UserId,
		usedAt: row.used_at as UtcIso8601,
	};
	if (row.usage_result === "completed")
		return { ...base, usageResult: { result: "completed" } };
	if (row.stuck_step_number === null)
		throw new Error("Stuck manual usage row has no step number");
	return {
		...base,
		usageResult: { result: "stuck", stepNumber: row.stuck_step_number },
	};
};

export class D1ManualUsageRepository implements ManualUsageRepository {
	constructor(private readonly database: D1Database) {}

	async listManualUsagesByManual(input: {
		tenantId: TenantId;
		manualId: ManualId;
	}): Promise<ManualUsage[]> {
		const result = await this.database
			.prepare(
				"SELECT manual_usage_id, tenant_id, manual_id, manual_version_number, user_id, used_at, usage_result, stuck_step_number FROM manual_usages WHERE tenant_id = ? AND manual_id = ? ORDER BY used_at, manual_usage_id",
			)
			.bind(input.tenantId, input.manualId)
			.all<ManualUsageRow>();
		return result.results.map(mapManualUsage);
	}

	async saveManualUsage(input: { manualUsage: ManualUsage }): Promise<void> {
		const { manualUsage } = input;
		await this.database
			.prepare(
				"INSERT INTO manual_usages (manual_usage_id, tenant_id, manual_id, manual_version_number, user_id, used_at, usage_result, stuck_step_number) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			)
			.bind(
				manualUsage.manualUsageId,
				manualUsage.tenantId,
				manualUsage.manualId,
				manualUsage.manualVersionNumber,
				manualUsage.userId,
				manualUsage.usedAt,
				manualUsage.usageResult.result,
				manualUsage.usageResult.result === "stuck"
					? manualUsage.usageResult.stepNumber
					: null,
			)
			.run();
	}
}
