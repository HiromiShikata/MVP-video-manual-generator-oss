import { toJstCalendarDate } from "../../domain/shared/toJstCalendarDate";
import type { WorkAnalysisCreateResult } from "./WorkAnalysisCreateUseCase";

export const subtractOneJstCalendarDay = (jstCalendarDate: string): string => {
	const previous = new Date(`${jstCalendarDate}T00:00:00Z`);
	previous.setUTCDate(previous.getUTCDate() - 1);
	return previous.toISOString().slice(0, 10);
};

export interface DailyWorkAnalysisRunInput {
	scheduledAt: string;
	newWorkAnalysisId: () => string;
}

export interface DailyWorkAnalysisRunDependencies {
	listTenantIds: () => Promise<string[]>;
	createWorkAnalysisForTenant: (input: {
		tenantId: string;
		workAnalysisId: string;
		analyzedAt: string;
		previousDayJstCalendarDate: string;
	}) => Promise<WorkAnalysisCreateResult>;
}

export const WorkAnalysisCreateForTenantsUseCase =
	(dependencies: DailyWorkAnalysisRunDependencies) =>
	async (
		input: DailyWorkAnalysisRunInput,
	): Promise<Array<{ tenantId: string; result: WorkAnalysisCreateResult }>> => {
		const scheduledJstDate = toJstCalendarDate(input.scheduledAt);
		if (scheduledJstDate.status === "error")
			throw new Error(`invalid scheduled instant: ${input.scheduledAt}`);
		const previousDayJstCalendarDate = subtractOneJstCalendarDay(
			scheduledJstDate.jstCalendarDate,
		);

		const tenantIds = await dependencies.listTenantIds();
		const results: Array<{
			tenantId: string;
			result: WorkAnalysisCreateResult;
		}> = [];
		const failures: Array<{ tenantId: string; error: unknown }> = [];
		for (const tenantId of tenantIds) {
			try {
				const result = await dependencies.createWorkAnalysisForTenant({
					tenantId,
					workAnalysisId: input.newWorkAnalysisId(),
					analyzedAt: input.scheduledAt,
					previousDayJstCalendarDate,
				});
				if (result.status === "error")
					throw new Error(
						`work analysis returned error status for tenant ${tenantId}: ${result.reason}`,
					);
				results.push({ tenantId, result });
			} catch (error) {
				failures.push({ tenantId, error });
			}
		}
		if (failures.length > 0)
			throw new AggregateError(
				failures.map((failure) => failure.error),
				`daily work analysis failed for tenants: ${failures.map((failure) => failure.tenantId).join(", ")}`,
			);
		return results;
	};
