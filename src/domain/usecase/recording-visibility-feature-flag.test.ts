import { describe, expect, it, vi } from "vitest";
import type { Recording } from "../recording/Recording";
import type { TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import { recordingGet } from "./recording-get";
import { recordingList } from "./recording-list";

const viewer: User = {
	userId: "viewer" as UserId,
	tenantId: "tenant-1" as TenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.test",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [{ userId: "viewer", organizationId: "organization-1" }],
	accountStatus: "active",
};
const recorder: User = {
	...viewer,
	userId: "recorder" as UserId,
	userOrganizationPositions: [
		{
			userId: "recorder",
			organizationId: "organization-1",
			positionId: "position-1",
		},
	],
	userOrganizations: [],
};
const recording: Recording = {
	recordingId: "recording" as Recording["recordingId"],
	recorderUserId: recorder.userId,
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "saved",
	stoppedAt: "2026-12-23T01:00:00Z",
};
const dependencies = () => ({
	recordingRepository: {
		listRecordingsByRecorderUserIds: vi.fn().mockResolvedValue([recording]),
		listAllRecordings: vi.fn().mockResolvedValue([recording]),
		findRecordingById: vi.fn().mockResolvedValue(recording),
		save: vi.fn(),
	},
	recordingSegmentRepository: {
		listSegments: vi.fn().mockResolvedValue([]),
		saveSegment: vi.fn(),
	},
	userDirectory: {
		findUserById: vi.fn().mockResolvedValue(recorder),
		listUsersByTenantId: vi.fn().mockResolvedValue([recorder]),
		listPositionsByTenantId: vi.fn().mockResolvedValue([]),
		listRolesByTenantId: vi.fn().mockResolvedValue([]),
		listSuperUserRoles: vi.fn().mockResolvedValue([]),
	},
});

describe("user-edit visibility wiring", () => {
	it.each([
		{
			enabled: false,
			expectedList: [],
			expectedGet: { status: "error", reason: "notFound" },
		},
		{
			enabled: true,
			expectedList: [recording.recordingId],
			expectedGet: { status: "ok" },
		},
	])(
		"applies viewable organizations when the flag is $enabled",
		async ({ enabled, expectedList, expectedGet }) => {
			const deps = dependencies();
			const featureFlags = enabled ? new Set(["user-edit"]) : new Set<string>();
			const listed = await recordingList(deps, viewer, featureFlags);
			const fetched = await recordingGet(
				deps,
				viewer,
				recording.recordingId,
				featureFlags,
			);
			expect(listed.map((item) => item.recordingId)).toEqual(expectedList);
			expect(fetched).toMatchObject(expectedGet);
		},
	);
});
