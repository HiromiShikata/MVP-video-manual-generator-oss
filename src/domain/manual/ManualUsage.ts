import type { ManualId, ManualUsageId, TenantId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";

export type ManualUsageResult =
	{ result: "completed" } | { result: "stuck"; stepNumber: number };

export interface ManualUsage {
	manualUsageId: ManualUsageId;
	tenantId: TenantId;
	manualId: ManualId;
	manualVersionNumber: number;
	userId: UserId;
	usedAt: UtcIso8601;
	usageResult: ManualUsageResult;
}

export type ManualUsageCreationResult =
	| { status: "ok"; manualUsage: ManualUsage }
	| {
			status: "error";
			reason:
				| "invalidManualVersionNumber"
				| "completedWithStepNumber"
				| "stuckWithoutStepNumber"
				| "stepNumberNotInVersion";
	  };

export const createManualUsage = (input: {
	manualUsageId: ManualUsageId;
	tenantId: TenantId;
	manualId: ManualId;
	manualVersionNumber: number;
	versionStepCount: number;
	userId: UserId;
	usedAt: UtcIso8601;
	result: "completed" | "stuck";
	stepNumber: number | null;
}): ManualUsageCreationResult => {
	if (
		!Number.isInteger(input.manualVersionNumber) ||
		input.manualVersionNumber < 1
	)
		return { status: "error", reason: "invalidManualVersionNumber" };

	const base = {
		manualUsageId: input.manualUsageId,
		tenantId: input.tenantId,
		manualId: input.manualId,
		manualVersionNumber: input.manualVersionNumber,
		userId: input.userId,
		usedAt: input.usedAt,
	};

	if (input.result === "completed") {
		if (input.stepNumber !== null)
			return { status: "error", reason: "completedWithStepNumber" };
		return {
			status: "ok",
			manualUsage: { ...base, usageResult: { result: "completed" } },
		};
	}

	if (input.stepNumber === null)
		return { status: "error", reason: "stuckWithoutStepNumber" };
	if (
		!Number.isInteger(input.stepNumber) ||
		input.stepNumber < 1 ||
		input.stepNumber > input.versionStepCount
	)
		return { status: "error", reason: "stepNumberNotInVersion" };
	return {
		status: "ok",
		manualUsage: {
			...base,
			usageResult: { result: "stuck", stepNumber: input.stepNumber },
		},
	};
};

export interface ManualUsageSummary {
	distinctUserCount: number;
	usageCount: number;
	mostFrequentStuckStepNumber: number | null;
	mostFrequentStuckCount: number;
}

export const summarizeManualUsages = (input: {
	manualId: ManualId;
	latestManualVersionNumber: number;
	usages: ManualUsage[];
}): ManualUsageSummary => {
	const usages = input.usages.filter(
		(usage) => usage.manualId === input.manualId,
	);
	const stuckCountByStepNumber = new Map<number, number>();
	for (const usage of usages) {
		if (usage.usageResult.result !== "stuck") continue;
		if (usage.manualVersionNumber !== input.latestManualVersionNumber) continue;
		const stepNumber = usage.usageResult.stepNumber;
		stuckCountByStepNumber.set(
			stepNumber,
			(stuckCountByStepNumber.get(stepNumber) ?? 0) + 1,
		);
	}

	let mostFrequentStuckStepNumber: number | null = null;
	let highestStuckCount = 0;
	for (const [stepNumber, stuckCount] of stuckCountByStepNumber) {
		if (
			stuckCount > highestStuckCount ||
			(stuckCount === highestStuckCount &&
				mostFrequentStuckStepNumber !== null &&
				stepNumber < mostFrequentStuckStepNumber)
		) {
			mostFrequentStuckStepNumber = stepNumber;
			highestStuckCount = stuckCount;
		}
	}

	return {
		distinctUserCount: new Set(usages.map((usage) => usage.userId)).size,
		usageCount: usages.length,
		mostFrequentStuckStepNumber,
		mostFrequentStuckCount: highestStuckCount,
	};
};
