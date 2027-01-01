import { describe, expect, it } from "vitest";
import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { ManualUsage } from "../../domain/manual/ManualUsage";
import type { ManualUsageRepository } from "../../domain/manual/ManualUsageRepository";
import type { ManualId, TenantId, UserId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualReading } from "../../domain/skill/ManualReading";
import type { User } from "../../domain/user/User";
import {
	InMemoryManualLookup,
	InMemoryManualRepository,
} from "../skill/skillTestDoubles";
import type { ManualDocumentStore } from "./manualPorts";
import {
	createManualUsageCreateUseCase,
	createManualUsageSummaryGetUseCase,
	type ManualUsageUseCaseDependencies,
} from "./manualUsage";

const tenantA = "tenant-a" as TenantId;
const tenantB = "tenant-b" as TenantId;
const manualId = "manual-1" as ManualId;
const now = "2026-12-31T00:00:00.000Z" as UtcIso8601;

const makeUser = (
	userId: string,
	tenantId: TenantId,
	accountStatus: "active" | "stopped" = "active",
): User =>
	({
		userId: userId as UserId,
		tenantId,
		displayName: userId,
		accountStatus,
	}) as unknown as User;

const viewerA = makeUser("user-a", tenantA);
const viewerA2 = makeUser("user-a2", tenantA);
const stoppedViewerA = makeUser("user-stopped", tenantA, "stopped");
const viewerB = makeUser("user-b", tenantB);

const documentWithSteps = (
	versionNumber: number,
	stepCount: number,
): ManualDocument => ({
	manualId,
	manualVersionNumber: versionNumber,
	prerequisites: [],
	completionCriteria: "done",
	steps: Array.from({ length: stepCount }, (_, index) => ({
		stepNumber: index + 1,
		instruction: `step ${index + 1}`,
		sceneRecordingId: "recording-1" as never,
		sceneRecordingOffsetSeconds: 0,
	})),
});

class InMemoryManualUsageRepository implements ManualUsageRepository {
	readonly saved: ManualUsage[] = [];
	constructor(private readonly initial: ManualUsage[] = []) {}
	async listManualUsagesByManual(input: {
		tenantId: TenantId;
		manualId: ManualId;
	}) {
		return [...this.initial, ...this.saved].filter(
			(usage) =>
				usage.tenantId === input.tenantId && usage.manualId === input.manualId,
		);
	}
	async saveManualUsage(input: { manualUsage: ManualUsage }) {
		this.saved.push(input.manualUsage);
	}
}

const usage = (
	id: string,
	userId: string,
	versionNumber: number,
	usageResult: ManualUsage["usageResult"],
	tenantId: TenantId = tenantA,
): ManualUsage => ({
	manualUsageId: id as never,
	tenantId,
	manualId,
	manualVersionNumber: versionNumber,
	userId: userId as UserId,
	usedAt: now,
	usageResult,
});

const dependencies = (options: {
	usageRepository?: InMemoryManualUsageRepository;
	stepCount?: number;
	readings?: ManualReading[];
	versionNumbers?: number[];
}): {
	deps: ManualUsageUseCaseDependencies;
	usageRepository: InMemoryManualUsageRepository;
} => {
	const usageRepository =
		options.usageRepository ?? new InMemoryManualUsageRepository();
	const versionNumbers = options.versionNumbers ?? [1];
	const stepCount = options.stepCount ?? 3;
	const documentStore: ManualDocumentStore = {
		saveManualDocument: async () => undefined,
		findManualDocument: async (input) =>
			versionNumbers.includes(input.manualVersionNumber)
				? documentWithSteps(input.manualVersionNumber, stepCount)
				: null,
	};
	return {
		usageRepository,
		deps: {
			manualLookup: new InMemoryManualLookup(
				[{ manualId, workId: "work-1", voiceReuseAllowed: false }],
				new Map([[manualId, tenantA]]),
			),
			manualRepository: new InMemoryManualRepository(
				[],
				versionNumbers.map((manualVersionNumber) => ({
					manualId,
					manualVersionNumber,
					createdAt: now,
					artifactKinds: ["document"],
				})),
			),
			manualDocumentStore: documentStore,
			manualUsageRepository: usageRepository,
			manualReadingRepository: {
				listManualReadings: async (input) =>
					(options.readings ?? []).filter(
						(reading) =>
							reading.manualId === input.manualId && input.tenantId === tenantA,
					),
			},
			now: () => now,
			newId: () => "usage-new",
		},
	};
};

describe("createManualUsageCreateUseCase", () => {
	type Case = {
		name: string;
		viewer: User;
		manualVersionNumber?: number;
		usageResult: "completed" | "stuck";
		stuckStepNumber: number | null;
		expected: { status: string; reason?: string };
	};
	const cases: Case[] = [
		{
			name: "a stuck usage with a step number inside the version is saved",
			viewer: viewerA,
			usageResult: "stuck",
			stuckStepNumber: 2,
			expected: { status: "ok" },
		},
		{
			name: "a completed usage without a step number is saved",
			viewer: viewerA,
			usageResult: "completed",
			stuckStepNumber: null,
			expected: { status: "ok" },
		},
		{
			name: "a stuck usage without a step number is rejected",
			viewer: viewerA,
			usageResult: "stuck",
			stuckStepNumber: null,
			expected: { status: "badRequest", reason: "stuckWithoutStepNumber" },
		},
		{
			name: "a stuck usage with a step number beyond the version is rejected",
			viewer: viewerA,
			usageResult: "stuck",
			stuckStepNumber: 4,
			expected: { status: "badRequest", reason: "stepNumberNotInVersion" },
		},
		{
			name: "a completed usage carrying a step number is rejected",
			viewer: viewerA,
			usageResult: "completed",
			stuckStepNumber: 1,
			expected: { status: "badRequest", reason: "completedWithStepNumber" },
		},
		{
			name: "a version that does not exist is not found",
			viewer: viewerA,
			manualVersionNumber: 9,
			usageResult: "completed",
			stuckStepNumber: null,
			expected: { status: "notFound" },
		},
		{
			name: "a manual of another tenant is forbidden",
			viewer: viewerB,
			usageResult: "completed",
			stuckStepNumber: null,
			expected: { status: "forbidden" },
		},
		{
			name: "a stopped account of the same tenant is forbidden",
			viewer: stoppedViewerA,
			usageResult: "completed",
			stuckStepNumber: null,
			expected: { status: "forbidden" },
		},
	];

	it.each(cases)("$name", async (testCase) => {
		const { deps, usageRepository } = dependencies({});
		const result = await createManualUsageCreateUseCase(deps)({
			viewer: testCase.viewer,
			manualId,
			manualVersionNumber: testCase.manualVersionNumber ?? 1,
			usageResult: testCase.usageResult,
			stuckStepNumber: testCase.stuckStepNumber,
		});
		expect(result).toMatchObject(testCase.expected);
		expect(usageRepository.saved.length).toBe(
			testCase.expected.status === "ok" ? 1 : 0,
		);
	});

	it("records the viewer, tenant, version and time of the usage", async () => {
		const { deps, usageRepository } = dependencies({});
		const result = await createManualUsageCreateUseCase(deps)({
			viewer: viewerA2,
			manualId,
			manualVersionNumber: 1,
			usageResult: "stuck",
			stuckStepNumber: 3,
		});
		expect(result).toEqual({ status: "ok", manualUsageId: "usage-new" });
		expect(usageRepository.saved).toEqual([
			{
				manualUsageId: "usage-new",
				tenantId: tenantA,
				manualId,
				manualVersionNumber: 1,
				userId: "user-a2",
				usedAt: now,
				usageResult: { result: "stuck", stepNumber: 3 },
			},
		]);
	});

	it("is not found for a manual that does not exist", async () => {
		const { deps } = dependencies({});
		const result = await createManualUsageCreateUseCase(deps)({
			viewer: viewerA,
			manualId: "missing-manual",
			manualVersionNumber: 1,
			usageResult: "completed",
			stuckStepNumber: null,
		});
		expect(result).toEqual({ status: "notFound" });
	});
});

describe("createManualUsageSummaryGetUseCase", () => {
	it("counts users, usages and the most frequent stuck step of the latest version only", async () => {
		const usageRepository = new InMemoryManualUsageRepository([
			usage("u1", "user-a", 1, { result: "stuck", stepNumber: 1 }),
			usage("u2", "user-a", 2, { result: "stuck", stepNumber: 2 }),
			usage("u3", "user-a2", 2, { result: "stuck", stepNumber: 2 }),
			usage("u4", "user-a2", 2, { result: "completed" }),
			usage("u5", "user-b", 2, { result: "stuck", stepNumber: 1 }, tenantB),
		]);
		const { deps } = dependencies({
			usageRepository,
			versionNumbers: [1, 2],
			readings: [
				{
					manualId,
					manualVersionNumber: 1,
					readerUserId: "user-old" as UserId,
					completedAt: now,
				},
				{
					manualId,
					manualVersionNumber: 2,
					readerUserId: "user-a" as UserId,
					completedAt: now,
				},
			],
		});
		const result = await createManualUsageSummaryGetUseCase(deps)({
			viewer: viewerA,
			manualId,
		});
		expect(result).toEqual({
			status: "ok",
			manualId,
			readerCount: 1,
			usageUserCount: 2,
			usageCount: 4,
			mostFrequentStuckStepNumber: 2,
			mostFrequentStuckCount: 2,
		});
	});

	it.each([
		{ name: "another tenant", viewer: viewerB, status: "forbidden" },
		{ name: "a stopped account", viewer: stoppedViewerA, status: "forbidden" },
	])("is $status for $name", async ({ viewer, status }) => {
		const { deps } = dependencies({});
		const result = await createManualUsageSummaryGetUseCase(deps)({
			viewer,
			manualId,
		});
		expect(result).toEqual({ status });
	});
});
