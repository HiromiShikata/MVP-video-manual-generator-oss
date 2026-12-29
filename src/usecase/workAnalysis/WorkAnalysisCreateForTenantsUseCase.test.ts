import { describe, expect, it } from "vitest";
import {
	subtractOneJstCalendarDay,
	WorkAnalysisCreateForTenantsUseCase,
} from "./WorkAnalysisCreateForTenantsUseCase";

describe("subtractOneJstCalendarDay", () => {
	it.each([
		{
			caseName: "a month boundary",
			input: "2027-01-01",
			expected: "2026-12-31",
		},
		{ caseName: "a leap day", input: "2028-03-01", expected: "2028-02-29" },
		{
			caseName: "an ordinary day",
			input: "2026-12-23",
			expected: "2026-12-22",
		},
	])("returns the day before for $caseName", ({ input, expected }) => {
		expect(subtractOneJstCalendarDay(input)).toBe(expected);
	});
});

describe("runDailyWorkAnalysisForTenants", () => {
	const noopResult = {
		status: "skipped" as const,
		reason: "notEnoughRecordingDays" as const,
		recordingDayCount: 1,
	};

	it("runs 05:00 JST (20:00Z is 05:00 JST the next day) and analyses the JST day before that run for every tenant", async () => {
		const calls: Array<{
			tenantId: string;
			workAnalysisId: string;
			analyzedAt: string;
			previousDayJstCalendarDate: string;
		}> = [];
		const run = WorkAnalysisCreateForTenantsUseCase({
			listTenantIds: async () => ["tenantA", "tenantB"],
			createWorkAnalysisForTenant: async (input) => {
				calls.push(input);
				return noopResult;
			},
		});

		const results = await run({
			scheduledAt: "2026-12-23T20:00:00Z",
			newWorkAnalysisId: () => "wa-new",
		});

		expect(
			calls.map((call) => [call.tenantId, call.previousDayJstCalendarDate]),
		).toEqual([
			["tenantA", "2026-12-23"],
			["tenantB", "2026-12-23"],
		]);
		expect(results.map((result) => result.tenantId)).toEqual([
			"tenantA",
			"tenantB",
		]);
	});

	it("keeps running the other tenants and then reports every failed tenant", async () => {
		const attempted: string[] = [];
		const run = WorkAnalysisCreateForTenantsUseCase({
			listTenantIds: async () => ["tenantA", "tenantB", "tenantC"],
			createWorkAnalysisForTenant: async (input) => {
				attempted.push(input.tenantId);
				if (input.tenantId !== "tenantC")
					throw new Error(`failed ${input.tenantId}`);
				return noopResult;
			},
		});

		const failure = await run({
			scheduledAt: "2026-12-23T20:00:00Z",
			newWorkAnalysisId: () => "wa-new",
		}).catch((error: unknown) => error);

		expect(attempted).toEqual(["tenantA", "tenantB", "tenantC"]);
		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).message).toContain("tenantA, tenantB");
		expect((failure as AggregateError).errors).toHaveLength(2);
	});

	it("saves the successful tenant result before propagating another tenant's recording failure", async () => {
		const savedTenantIds: string[] = [];
		const run = WorkAnalysisCreateForTenantsUseCase({
			listTenantIds: async () => ["tenantA", "tenantB"],
			createWorkAnalysisForTenant: async (input) => {
				if (input.tenantId === "tenantA")
					throw new AggregateError(
						[new Error("transcription failed for recording-a")],
						"recording analysis failed",
					);
				savedTenantIds.push(input.tenantId);
				return noopResult;
			},
		});

		const failure = await run({
			scheduledAt: "2026-12-23T20:00:00Z",
			newWorkAnalysisId: () => "wa-new",
		}).catch((error: unknown) => error);

		expect(savedTenantIds).toEqual(["tenantB"]);
		expect(failure).toBeInstanceOf(AggregateError);
		expect((failure as AggregateError).errors).toEqual([
			expect.objectContaining({ message: "recording analysis failed" }),
		]);
	});

	it("runs every tenant when some return an error status, then reports each errored tenant", async () => {
		const errorResult = {
			status: "error" as const,
			reason: "invalidRecordingTime" as const,
		};
		const cases: Array<{
			caseName: string;
			tenantIds: string[];
			erroredTenantIds: string[];
		}> = [
			{
				caseName: "the first tenant returns an error status",
				tenantIds: ["tenantA", "tenantB", "tenantC"],
				erroredTenantIds: ["tenantA"],
			},
			{
				caseName: "the middle tenant returns an error status",
				tenantIds: ["tenantA", "tenantB", "tenantC"],
				erroredTenantIds: ["tenantB"],
			},
			{
				caseName: "the last tenant returns an error status",
				tenantIds: ["tenantA", "tenantB", "tenantC"],
				erroredTenantIds: ["tenantC"],
			},
			{
				caseName: "two tenants return an error status",
				tenantIds: ["tenantA", "tenantB", "tenantC"],
				erroredTenantIds: ["tenantA", "tenantC"],
			},
		];

		for (const { caseName, tenantIds, erroredTenantIds } of cases) {
			const attempted: string[] = [];
			const run = WorkAnalysisCreateForTenantsUseCase({
				listTenantIds: async () => tenantIds,
				createWorkAnalysisForTenant: async (input) => {
					attempted.push(input.tenantId);
					return erroredTenantIds.includes(input.tenantId)
						? errorResult
						: noopResult;
				},
			});

			const failure = await run({
				scheduledAt: "2026-12-23T20:00:00Z",
				newWorkAnalysisId: () => "wa-new",
			}).catch((error: unknown) => error);

			expect(attempted, caseName).toEqual(tenantIds);
			expect(failure, caseName).toBeInstanceOf(AggregateError);
			const message = (failure as AggregateError).message;
			for (const tenantId of erroredTenantIds) {
				expect(message, caseName).toContain(tenantId);
			}
			for (const tenantId of tenantIds) {
				if (erroredTenantIds.includes(tenantId)) continue;
				expect(message, caseName).not.toContain(tenantId);
			}
		}
	});

	it("rejects a scheduled instant that is not a valid time", async () => {
		const run = WorkAnalysisCreateForTenantsUseCase({
			listTenantIds: async () => [],
			createWorkAnalysisForTenant: async () => noopResult,
		});

		await expect(
			run({ scheduledAt: "yesterday", newWorkAnalysisId: () => "wa" }),
		).rejects.toThrow("invalid scheduled instant");
	});
});
