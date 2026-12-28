import { describe, expect, it } from "vitest";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { ManualId } from "../shared/ids";
import { appendManualVersion, createFirstManualVersion } from "./ManualVersion";
import type { ManualVersion } from "./ManualVersion";

const manualId = "manual-1" as ManualId;
const createdAt = "2026-12-23T00:00:00Z" as UtcIso8601;

describe("manual versions", () => {
	it("creates the first version without artifacts", () => {
		expect(createFirstManualVersion(manualId, createdAt)).toEqual({
			manualId,
			manualVersionNumber: 1,
			createdAt,
			artifactKinds: [],
		});
	});

	it.each([
		{ existing: [], expectedNumber: 1 },
		{
			existing: [
				{ manualId, manualVersionNumber: 1 },
				{ manualId, manualVersionNumber: 2 },
			],
			expectedNumber: 3,
		},
	])(
		"appends the next manual version number",
		({ existing, expectedNumber }) => {
			const result = appendManualVersion(
				existing as ManualVersion[],
				manualId,
				createdAt,
			);
			expect(result.manualVersionNumber).toBe(expectedNumber);
			expect(result.manualId).toBe(manualId);
		},
	);
});
