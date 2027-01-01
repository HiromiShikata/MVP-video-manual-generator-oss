import { beforeEach, describe, expect, it } from "vitest";
import type { ManualDocument } from "../../../domain/manual/createManualDocument";
import type { ManualUsage } from "../../../domain/manual/ManualUsage";
import type { ManualUsageRepository } from "../../../domain/manual/ManualUsageRepository";
import type { ManualId, TenantId, UserId } from "../../../domain/shared/ids";
import type { UtcIso8601 } from "../../../domain/shared/UtcIso8601";
import type { User } from "../../../domain/user/User";
import {
	InMemoryManualLookup,
	InMemoryManualRepository,
} from "../../../usecase/skill/skillTestDoubles";
import {
	handleManualUsageRequest,
	isManualUsagePath,
	type ManualUsageEndpointDependencies,
} from "./manualUsageEndpoint";

const tenantA = "tenant-a" as TenantId;
const tenantB = "tenant-b" as TenantId;
const manualId = "manual-1" as ManualId;
const now = "2026-12-31T00:00:00.000Z" as UtcIso8601;
const viewerA = {
	userId: "user-a" as UserId,
	tenantId: tenantA,
	accountStatus: "active",
} as unknown as User;
const viewerB = {
	userId: "user-b" as UserId,
	tenantId: tenantB,
	accountStatus: "active",
} as unknown as User;

const savedUsages: ManualUsage[] = [];
const usageRepository: ManualUsageRepository = {
	listManualUsagesByManual: async (input) =>
		savedUsages.filter(
			(usage) =>
				usage.tenantId === input.tenantId && usage.manualId === input.manualId,
		),
	saveManualUsage: async (input) => {
		savedUsages.push(input.manualUsage);
	},
};

const document: ManualDocument = {
	manualId,
	manualVersionNumber: 1,
	prerequisites: [],
	completionCriteria: "done",
	steps: [1, 2, 3].map((stepNumber) => ({
		stepNumber,
		instruction: `step ${stepNumber}`,
		sceneRecordingId: "recording-1" as never,
		sceneRecordingOffsetSeconds: 0,
	})),
};

const dependencies = (
	viewer: User | null,
): ManualUsageEndpointDependencies => ({
	viewerResolver: async () => viewer,
	manualLookup: new InMemoryManualLookup(
		[{ manualId, workId: "work-1", voiceReuseAllowed: false }],
		new Map([[manualId, tenantA]]),
	),
	manualRepository: new InMemoryManualRepository(
		[],
		[
			{
				manualId,
				manualVersionNumber: 1,
				createdAt: now,
				artifactKinds: ["document"],
			},
		],
	),
	manualDocumentStore: {
		saveManualDocument: async () => undefined,
		findManualDocument: async () => document,
	},
	manualUsageRepository: usageRepository,
	manualReadingRepository: {
		listManualReadings: async () => [],
	},
	now: () => now,
	newId: () => "usage-1",
});

const postUsage = (
	body: unknown,
	path = `/api/manuals/${manualId}/versions/1/usages`,
) =>
	new Request(`https://example.test${path}`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: typeof body === "string" ? body : JSON.stringify(body),
	});

describe("isManualUsagePath", () => {
	it.each([
		{ path: `/api/manuals/${manualId}/versions/1/usages`, expected: true },
		{ path: `/api/manuals/${manualId}/usage-summary`, expected: true },
		{ path: `/api/manuals/${manualId}/versions/1/readings`, expected: false },
		{ path: "/api/manuals", expected: false },
	])("is $expected for $path", ({ path, expected }) => {
		expect(isManualUsagePath(path)).toBe(expected);
	});
});

describe("handleManualUsageRequest", () => {
	beforeEach(() => {
		savedUsages.length = 0;
	});

	it("returns null for a path it does not own", async () => {
		const response = await handleManualUsageRequest(
			new Request("https://example.test/api/manuals"),
			dependencies(viewerA),
		);
		expect(response).toBeNull();
	});

	it("returns 401 without a viewer", async () => {
		const response = await handleManualUsageRequest(
			postUsage({ usageResult: "completed", stuckStepNumber: null }),
			dependencies(null),
		);
		expect(response?.status).toBe(401);
	});

	it("returns 201 with the saved usage id for a completed usage", async () => {
		const response = await handleManualUsageRequest(
			postUsage({ usageResult: "completed", stuckStepNumber: null }),
			dependencies(viewerA),
		);
		expect(response?.status).toBe(201);
		expect(await response?.json()).toEqual({ manualUsageId: "usage-1" });
	});

	it.each([
		{
			name: "an unknown usage result",
			body: { usageResult: "skipped", stuckStepNumber: null },
			status: 400,
			json: { error: "badRequest" },
		},
		{
			name: "a body that is not JSON",
			body: "{not json",
			status: 400,
			json: { error: "badRequest" },
		},
		{
			name: "a stuck usage without a step number",
			body: { usageResult: "stuck", stuckStepNumber: null },
			status: 400,
			json: { error: "badRequest", reason: "stuckWithoutStepNumber" },
		},
	])("returns $status for $name", async ({ body, status, json }) => {
		const response = await handleManualUsageRequest(
			postUsage(body),
			dependencies(viewerA),
		);
		expect(response?.status).toBe(status);
		expect(await response?.json()).toEqual(json);
	});

	it("returns 404 for a version that does not exist", async () => {
		const response = await handleManualUsageRequest(
			postUsage(
				{ usageResult: "completed", stuckStepNumber: null },
				`/api/manuals/${manualId}/versions/7/usages`,
			),
			dependencies(viewerA),
		);
		expect(response?.status).toBe(404);
		expect(await response?.json()).toEqual({ error: "notFound" });
	});

	it("returns 403 for a manual of another tenant", async () => {
		const response = await handleManualUsageRequest(
			postUsage({ usageResult: "completed", stuckStepNumber: null }),
			dependencies(viewerB),
		);
		expect(response?.status).toBe(403);
		expect(await response?.json()).toEqual({ error: "notAllowed" });
	});

	it("returns the summary with the reader count and usage counts for GET", async () => {
		const response = await handleManualUsageRequest(
			new Request(`https://example.test/api/manuals/${manualId}/usage-summary`),
			dependencies(viewerA),
		);
		expect(response?.status).toBe(200);
		expect(await response?.json()).toEqual({
			manualId,
			readerCount: 0,
			usageUserCount: 0,
			usageCount: 0,
			mostFrequentStuckStepNumber: null,
			mostFrequentStuckCount: 0,
		});
	});

	it("returns the most frequent stuck step and how many times it got stuck", async () => {
		for (const stuckStepNumber of [2, 3, 2]) {
			await handleManualUsageRequest(
				postUsage({ usageResult: "stuck", stuckStepNumber }),
				dependencies(viewerA),
			);
		}
		const response = await handleManualUsageRequest(
			new Request(`https://example.test/api/manuals/${manualId}/usage-summary`),
			dependencies(viewerA),
		);
		expect(await response?.json()).toMatchObject({
			mostFrequentStuckStepNumber: 2,
			mostFrequentStuckCount: 2,
		});
	});

	it("returns 403 for the summary of another tenant", async () => {
		const response = await handleManualUsageRequest(
			new Request(`https://example.test/api/manuals/${manualId}/usage-summary`),
			dependencies(viewerB),
		);
		expect(response?.status).toBe(403);
	});
});
