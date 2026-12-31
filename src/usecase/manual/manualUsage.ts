import {
	createManualUsage,
	summarizeManualUsages,
} from "../../domain/manual/ManualUsage";
import type { ManualUsageRepository } from "../../domain/manual/ManualUsageRepository";
import { type ManualUsageId, parseManualId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualReadingRepository } from "../../domain/skill/ManualReadingRepository";
import type { User } from "../../domain/user/User";
import { checkManualAccess } from "./manualAccess";
import type {
	ManualDocumentStore,
	ManualLookup,
	ManualRepository,
} from "./manualPorts";

export type ManualUsageUseCaseDependencies = {
	manualLookup: ManualLookup;
	manualRepository: Pick<ManualRepository, "listManualVersionsByManualId">;
	manualDocumentStore: ManualDocumentStore;
	manualUsageRepository: ManualUsageRepository;
	manualReadingRepository: Pick<ManualReadingRepository, "listManualReadings">;
	now: () => UtcIso8601;
	newId: () => string;
};

export const createManualUsageCreateUseCase =
	(deps: ManualUsageUseCaseDependencies) =>
	async (input: {
		viewer: User;
		manualId: string;
		manualVersionNumber: number;
		usageResult: "completed" | "stuck";
		stuckStepNumber: number | null;
	}) => {
		const manualId = parseManualId(input.manualId);
		if (manualId === null) return { status: "notFound" as const };
		const access = await checkManualAccess(
			deps.manualLookup,
			input.viewer,
			manualId,
		);
		if (access === "notFound") return { status: "notFound" as const };
		if (access === "notAllowed") return { status: "forbidden" as const };
		const versions = await deps.manualRepository.listManualVersionsByManualId({
			manualId,
		});
		if (
			!versions.some(
				(version) => version.manualVersionNumber === input.manualVersionNumber,
			)
		)
			return { status: "notFound" as const };
		const document = await deps.manualDocumentStore.findManualDocument({
			manualId,
			manualVersionNumber: input.manualVersionNumber,
		});
		if (document === null) return { status: "notFound" as const };
		const created = createManualUsage({
			manualUsageId: deps.newId() as ManualUsageId,
			tenantId: input.viewer.tenantId,
			manualId,
			manualVersionNumber: input.manualVersionNumber,
			versionStepCount: document.steps.length,
			userId: input.viewer.userId,
			usedAt: deps.now(),
			result: input.usageResult,
			stepNumber: input.stuckStepNumber,
		});
		if (created.status === "error")
			return { status: "badRequest" as const, reason: created.reason };
		await deps.manualUsageRepository.saveManualUsage({
			manualUsage: created.manualUsage,
		});
		return {
			status: "ok" as const,
			manualUsageId: created.manualUsage.manualUsageId,
		};
	};

export const createManualUsageSummaryGetUseCase =
	(deps: ManualUsageUseCaseDependencies) =>
	async (input: { viewer: User; manualId: string }) => {
		const manualId = parseManualId(input.manualId);
		if (manualId === null) return { status: "notFound" as const };
		const access = await checkManualAccess(
			deps.manualLookup,
			input.viewer,
			manualId,
		);
		if (access === "notFound") return { status: "notFound" as const };
		if (access === "notAllowed") return { status: "forbidden" as const };
		const versions = await deps.manualRepository.listManualVersionsByManualId({
			manualId,
		});
		if (versions.length === 0) return { status: "notFound" as const };
		const latestManualVersionNumber = Math.max(
			...versions.map((version) => version.manualVersionNumber),
		);
		const [usages, readings] = await Promise.all([
			deps.manualUsageRepository.listManualUsagesByManual({
				tenantId: input.viewer.tenantId,
				manualId,
			}),
			deps.manualReadingRepository.listManualReadings({
				tenantId: input.viewer.tenantId,
				manualId,
			}),
		]);
		const summary = summarizeManualUsages({
			manualId,
			latestManualVersionNumber,
			usages,
		});
		const readerCount = new Set(
			readings
				.filter(
					(reading) =>
						reading.manualVersionNumber === latestManualVersionNumber,
				)
				.map((reading) => reading.readerUserId),
		).size;
		return {
			status: "ok" as const,
			manualId,
			readerCount,
			usageUserCount: summary.distinctUserCount,
			usageCount: summary.usageCount,
			mostFrequentStuckStepNumber: summary.mostFrequentStuckStepNumber,
			mostFrequentStuckCount: summary.mostFrequentStuckCount,
		};
	};
