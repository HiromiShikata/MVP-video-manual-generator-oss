import { describe, expect, it } from "vitest";
import type { TenantId, UserId, WorkNoteId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import { createWorkNote, type WorkNote } from "../work/WorkNote";
import {
	calculateSkillLevelCandidate,
	type SkillLevelEvidence,
} from "./skillLevelRules";
import {
	calculateSkillLevelEvidence,
	selectCountedSkillWorkOccurrences,
} from "./skillOccurrences";

const tenantId = "tenant-1" as TenantId;
const userId = "user-1";
const createdAt = "2026-12-31T00:00:00.000Z" as UtcIso8601;
const userRegisteredWorkId = "user-registered-work-1";

const workNotes: WorkNote[] = [1, 2, 3, 4, 5].map((index) => {
	const result = createWorkNote({
		workNoteId: `note-${index}` as WorkNoteId,
		workId: userRegisteredWorkId,
		tenantId,
		authorUserId: userId as UserId,
		inputKind: "text",
		noteText: `tip ${index}`,
		createdAt,
	});
	if (result.status !== "ok") throw new Error("fixture note must be valid");
	return result.workNote;
});

const evidenceFor = (
	hasReadCurrentManual: boolean,
	hasSharedManual: boolean,
): SkillLevelEvidence => {
	// Work notes and user-registered works are not inputs to the recorded
	// occurrences, so the counted occurrences for the linked work stay empty.
	const countedOccurrences = selectCountedSkillWorkOccurrences({
		occurrences: [],
		linkedWorkIds: [userRegisteredWorkId],
	});
	return calculateSkillLevelEvidence({
		countedOccurrences,
		userId,
		referenceDurationSeconds: null,
		hasReadCurrentManual,
		hasSharedManual,
	});
};

describe("work notes and user-registered works do not count as occurrences", () => {
	it("keeps the occurrence count at zero even with work notes on the linked work", () => {
		expect(workNotes).toHaveLength(5);
		expect(evidenceFor(true, true).occurrenceCount).toBe(0);
	});

	it.each([
		{ hasReadCurrentManual: true, hasSharedManual: true, expected: 1 },
		{ hasReadCurrentManual: true, hasSharedManual: false, expected: 1 },
		{ hasReadCurrentManual: false, hasSharedManual: true, expected: null },
	])(
		"candidate is at most level 1 (read=$hasReadCurrentManual, shared=$hasSharedManual)",
		({ hasReadCurrentManual, hasSharedManual, expected }) => {
			expect(
				calculateSkillLevelCandidate(
					evidenceFor(hasReadCurrentManual, hasSharedManual),
				),
			).toBe(expected);
		},
	);
});
