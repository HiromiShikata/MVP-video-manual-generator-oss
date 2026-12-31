import { describe, expect, it } from "vitest";
import type { ManualId, ManualUsageId, TenantId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import {
	createManualUsage,
	type ManualUsage,
	summarizeManualUsages,
} from "./ManualUsage";

const tenantId = "tenant-1" as TenantId;
const manualId = "manual-1" as ManualId;
const usedAt = "2026-12-31T00:00:00.000Z" as UtcIso8601;

const base = {
	manualUsageId: "usage-1" as ManualUsageId,
	tenantId,
	manualId,
	manualVersionNumber: 1,
	versionStepCount: 3,
	userId: "user-1" as UserId,
	usedAt,
};

describe("createManualUsage", () => {
	it.each([
		{
			name: "completed without a step number",
			result: "completed" as const,
			stepNumber: null,
			expected: { result: "completed" },
		},
		{
			name: "stuck on the first step",
			result: "stuck" as const,
			stepNumber: 1,
			expected: { result: "stuck", stepNumber: 1 },
		},
		{
			name: "stuck on the last step",
			result: "stuck" as const,
			stepNumber: 3,
			expected: { result: "stuck", stepNumber: 3 },
		},
	])("accepts $name", ({ result, stepNumber, expected }) => {
		const created = createManualUsage({ ...base, result, stepNumber });
		expect(created).toEqual({
			status: "ok",
			manualUsage: expect.objectContaining({ usageResult: expected }),
		});
	});

	it.each([
		{
			name: "completed with a step number",
			result: "completed" as const,
			stepNumber: 1,
			reason: "completedWithStepNumber",
		},
		{
			name: "stuck without a step number",
			result: "stuck" as const,
			stepNumber: null,
			reason: "stuckWithoutStepNumber",
		},
		{
			name: "stuck on a step beyond the version",
			result: "stuck" as const,
			stepNumber: 4,
			reason: "stepNumberNotInVersion",
		},
		{
			name: "stuck on step zero",
			result: "stuck" as const,
			stepNumber: 0,
			reason: "stepNumberNotInVersion",
		},
		{
			name: "version number zero",
			result: "completed" as const,
			stepNumber: null,
			reason: "invalidManualVersionNumber",
			manualVersionNumber: 0,
		},
	])("rejects $name", ({ result, stepNumber, reason, manualVersionNumber }) => {
		expect(
			createManualUsage({
				...base,
				result,
				stepNumber,
				manualVersionNumber: manualVersionNumber ?? 1,
			}),
		).toEqual({ status: "error", reason });
	});
});

const usage = (
	id: string,
	userId: string,
	usageResult: ManualUsage["usageResult"],
	usageManualId: string = manualId,
): ManualUsage => ({
	manualUsageId: id as ManualUsageId,
	tenantId,
	manualId: usageManualId as ManualId,
	manualVersionNumber: 1,
	userId: userId as UserId,
	usedAt,
	usageResult,
});

describe("summarizeManualUsages", () => {
	it.each([
		{
			name: "no usage",
			usages: [],
			expected: {
				distinctUserCount: 0,
				usageCount: 0,
				mostFrequentStuckStepNumber: null,
				mostFrequentStuckCount: 0,
			},
		},
		{
			name: "completed usages only",
			usages: [
				usage("a", "u1", { result: "completed" }),
				usage("b", "u2", { result: "completed" }),
			],
			expected: {
				distinctUserCount: 2,
				usageCount: 2,
				mostFrequentStuckStepNumber: null,
				mostFrequentStuckCount: 0,
			},
		},
		{
			name: "most frequent stuck step",
			usages: [
				usage("a", "u1", { result: "stuck", stepNumber: 2 }),
				usage("b", "u2", { result: "stuck", stepNumber: 3 }),
				usage("c", "u1", { result: "stuck", stepNumber: 3 }),
				usage("d", "u3", { result: "completed" }),
			],
			expected: {
				distinctUserCount: 3,
				usageCount: 4,
				mostFrequentStuckStepNumber: 3,
				mostFrequentStuckCount: 2,
			},
		},
		{
			name: "tie resolves to the lowest step number",
			usages: [
				usage("a", "u1", { result: "stuck", stepNumber: 3 }),
				usage("b", "u2", { result: "stuck", stepNumber: 2 }),
			],
			expected: {
				distinctUserCount: 2,
				usageCount: 2,
				mostFrequentStuckStepNumber: 2,
				mostFrequentStuckCount: 1,
			},
		},
		{
			name: "usages of another manual are ignored",
			usages: [
				usage("a", "u1", { result: "stuck", stepNumber: 1 }, "manual-2"),
			],
			expected: {
				distinctUserCount: 0,
				usageCount: 0,
				mostFrequentStuckStepNumber: null,
				mostFrequentStuckCount: 0,
			},
		},
	])("$name", ({ usages, expected }) => {
		expect(
			summarizeManualUsages({ manualId, latestManualVersionNumber: 1, usages }),
		).toEqual(expected);
	});

	it("counts stuck steps only in the latest version, but counts users and usages across versions", () => {
		const usages = [
			{
				...usage("a", "u1", { result: "stuck", stepNumber: 1 }),
				manualVersionNumber: 1,
			},
			{
				...usage("b", "u2", { result: "stuck", stepNumber: 1 }),
				manualVersionNumber: 1,
			},
			{
				...usage("c", "u3", { result: "stuck", stepNumber: 2 }),
				manualVersionNumber: 2,
			},
			{ ...usage("d", "u1", { result: "completed" }), manualVersionNumber: 2 },
		];
		expect(
			summarizeManualUsages({ manualId, latestManualVersionNumber: 2, usages }),
		).toEqual({
			distinctUserCount: 3,
			usageCount: 4,
			mostFrequentStuckStepNumber: 2,
			mostFrequentStuckCount: 1,
		});
	});
});
