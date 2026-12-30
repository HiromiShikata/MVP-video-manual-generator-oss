import { describe, expect, it } from "vitest";
import type { ManualId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import {
	createManualReading,
	hasReadManualVersion,
	type ManualReading,
} from "./ManualReading";

const manualId = "manual-1" as ManualId;
const reader = "staff" as UserId;
const completedAt = "2026-12-30T00:00:00.000Z" as UtcIso8601;

const reading = (
	manualVersionNumber: number,
	readerUserId: UserId = reader,
): ManualReading => ({
	manualId,
	manualVersionNumber,
	readerUserId,
	completedAt,
});

describe("manual reading creation", () => {
	it.each([
		{ manualVersionNumber: 0, ok: false },
		{ manualVersionNumber: 1.5, ok: false },
		{ manualVersionNumber: 1, ok: true },
	])(
		"version $manualVersionNumber is accepted: $ok",
		({ manualVersionNumber, ok }) => {
			const result = createManualReading(reading(manualVersionNumber));
			expect(result.status).toEqual(ok ? "ok" : "error");
		},
	);
});

describe("whether the person read a manual version", () => {
	it.each([
		{
			title: "is false when only an old version was read",
			readings: [reading(1)],
			versionNumber: 2,
			expected: false,
		},
		{
			title: "is true for the version that was read",
			readings: [reading(2)],
			versionNumber: 2,
			expected: true,
		},
		{
			title: "is false when another person read the version",
			readings: [reading(2, "other" as UserId)],
			versionNumber: 2,
			expected: false,
		},
	])("$title", ({ readings, versionNumber, expected }) => {
		expect(
			hasReadManualVersion({
				readings,
				manualId,
				manualVersionNumber: versionNumber,
				readerUserId: reader,
			}),
		).toEqual(expected);
	});
});
