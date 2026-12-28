import { describe, expect, it } from "vitest";
import type { WorkOccurrence } from "../work/WorkOccurrence";
import { filterWorkOccurrencesForViewer } from "./filterWorkOccurrencesForViewer";

const occurrences: WorkOccurrence[] = [
	{
		workId: "work-1",
		recordingId: "recording-hidden",
		workerUserId: "worker-1",
		startOffsetSeconds: 0,
		endOffsetSeconds: 10,
	},
	{
		workId: "work-2",
		recordingId: "recording-visible-2",
		workerUserId: "worker-2",
		startOffsetSeconds: 20,
		endOffsetSeconds: 30,
	},
	{
		workId: "work-3",
		recordingId: "recording-visible-1",
		workerUserId: "worker-3",
		startOffsetSeconds: 40,
		endOffsetSeconds: 50,
	},
];

describe("filterWorkOccurrencesForViewer", () => {
	it.each([
		{
			name: "keeps visible occurrences in input order",
			visibleRecordingIds: ["recording-visible-1", "recording-visible-2"],
			expected: [occurrences[1], occurrences[2]],
		},
		{
			name: "returns no occurrences when none are visible",
			visibleRecordingIds: [],
			expected: [],
		},
	])("$name", ({ visibleRecordingIds, expected }) => {
		const originalOccurrences = [...occurrences];
		const originalVisibleRecordingIds = [...visibleRecordingIds];

		const result = filterWorkOccurrencesForViewer({
			occurrences,
			visibleRecordingIds,
		});

		expect(result).toEqual(expected);
		expect(result).not.toBe(occurrences);
		expect(occurrences).toEqual(originalOccurrences);
		expect(visibleRecordingIds).toEqual(originalVisibleRecordingIds);
	});
});
