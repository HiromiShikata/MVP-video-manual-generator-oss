import { describe, expect, it } from "vitest";
import type { Recording } from "../recording/Recording";
import type { RecordingId, TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import { recordingWorkOccurrenceList } from "./recording-work-occurrence-list";

const viewer: User = {
	userId: "viewer" as UserId,
	tenantId: "tenant" as TenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	accountStatus: "active",
};
const recording: Recording = {
	recordingId: "recording" as RecordingId,
	recorderUserId: "viewer" as UserId,
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "saved",
	stoppedAt: "2026-12-23T01:00:00Z",
};
const occurrences = [
	{
		workId: "work-1",
		recordingId: "recording",
		workerUserId: "viewer",
		workName: "Review invoices",
		startOffsetSeconds: 30,
		endOffsetSeconds: 150,
	},
];

describe("recordingWorkOccurrenceList", () => {
	it.each([
		{
			name: "viewer may view the recording",
			storedRecording: recording,
			recorder: viewer,
			expected: { status: "ok", occurrences },
		},
		{
			name: "viewer may not view the recording",
			storedRecording: { ...recording, recorderUserId: "other" as UserId },
			recorder: { ...viewer, userId: "other" as UserId },
			expected: { status: "error", reason: "notFound" },
		},
		{
			name: "recording is not found",
			storedRecording: null,
			recorder: null,
			expected: { status: "error", reason: "notFound" },
		},
	])(
		"returns the expected result when $name",
		async ({ storedRecording, recorder, expected }) => {
			const result = await recordingWorkOccurrenceList(
				{
					recordingRepository: {
						findRecordingById: async () => storedRecording,
					},
					workOccurrenceRepository: {
						listByRecordingId: async () => occurrences,
					},
					userDirectory: {
						findUserById: async () => recorder,
						listPositionsByTenantId: async () => [],
						listRolesByTenantId: async () => [],
						listSuperUserRoles: async () => [],
					},
				} as never,
				viewer,
				recording.recordingId,
			);
			expect(result).toEqual(expected);
		},
	);
});
