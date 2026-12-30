import { describe, expect, it, vi } from "vitest";
import type { Recording } from "../recording/Recording";
import type { Role } from "../role/Role";
import type { RecordingId, TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import { recordingGet } from "./recording-get";

const viewer: User = {
	userId: "viewer" as UserId,
	tenantId: "tenant" as TenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};
const recording: Recording = {
	recordingId: "recording" as RecordingId,
	recorderUserId: "viewer" as UserId,
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "saved",
	stoppedAt: "2026-12-23T01:00:00Z",
};
const dependencies = (
	storedRecording: Recording | null,
	segments = [
		{ segmentSequenceNumber: 1, segmentByteSize: 10 },
		{ segmentSequenceNumber: 2, segmentByteSize: 20 },
	],
) => ({
	recordingRepository: {
		listAllRecordings: vi.fn().mockResolvedValue([]),
		findRecordingById: vi.fn().mockResolvedValue(storedRecording),
		listRecordingsByRecorderUserIds: vi.fn(),
		save: vi.fn(),
	},
	recordingSegmentRepository: {
		listSegments: vi.fn().mockResolvedValue(segments),
		saveSegment: vi.fn(),
	},
	userDirectory: {
		listSuperUserRoles: vi.fn().mockResolvedValue([]),
		findUserById: vi.fn().mockResolvedValue(viewer),
		listUsersByTenantId: vi.fn(),
		listPositionsByTenantId: vi.fn().mockResolvedValue([]),
		listRolesByTenantId: vi.fn().mockResolvedValue([]),
	},
});

describe("recordingGet", () => {
	it.each([
		{
			name: "missing recording",
			storedRecording: null,
			expected: { status: "error", reason: "notFound" },
		},
		{
			name: "invisible recording",
			storedRecording: { ...recording, recorderUserId: "other" as UserId },
			expected: { status: "error", reason: "notFound" },
		},
	])("does not leak $name", async ({ storedRecording, expected }) => {
		const result = await recordingGet(
			dependencies(storedRecording),
			viewer,
			recording.recordingId,
		);
		expect(result).toEqual(expected);
	});

	it("returns a visible recording and segments in sequence order", async () => {
		const result = await recordingGet(
			dependencies(recording, [
				{ segmentSequenceNumber: 2, segmentByteSize: 20 },
				{ segmentSequenceNumber: 1, segmentByteSize: 10 },
			]),
			viewer,
			recording.recordingId,
		);
		expect(result).toEqual({
			status: "ok",
			recording,
			segments: [
				{ segmentSequenceNumber: 1, segmentByteSize: 10 },
				{ segmentSequenceNumber: 2, segmentByteSize: 20 },
			],
		});
	});

	it("lets a SuperAdmin open a recording of another tenant", async () => {
		const otherTenantUser: User = {
			...viewer,
			userId: "other" as UserId,
			tenantId: "other-tenant" as TenantId,
		};
		const superUserRole = {
			roleId: "super" as Role["roleId"],
			roleKind: "superUser" as const,
			tenantId: null,
			roleName: "SuperAdmin",
			permissionCodes: ["viewAcrossOrganizations" as const],
		} as Role;
		const deps = dependencies({
			...recording,
			recorderUserId: "other" as UserId,
		});
		deps.userDirectory.findUserById = vi
			.fn()
			.mockResolvedValue(otherTenantUser);
		deps.userDirectory.listSuperUserRoles = vi
			.fn()
			.mockResolvedValue([superUserRole]);
		const result = await recordingGet(
			deps,
			{ ...viewer, roleIds: ["super"] },
			"recording" as RecordingId,
		);
		expect(result.status).toBe("ok");
	});
});
