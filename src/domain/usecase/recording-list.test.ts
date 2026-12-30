import { describe, expect, it, vi } from "vitest";
import type { Position } from "../position/Position";
import type { Recording } from "../recording/Recording";
import type { Role } from "../role/Role";
import type { TenantId, UserId } from "../shared/ids";
import type { User } from "../user/User";
import { recordingList } from "./recording-list";

const user = (
	userId: string,
	tenantId = "tenant-1",
	roleIds: string[] = [],
	positions: Array<[string, string]> = [],
): User => ({
	userId: userId as UserId,
	tenantId: tenantId as TenantId,
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds,
	userOrganizationPositions: positions.map(([organizationId, positionId]) => ({
		userId: userId as UserId,
		organizationId,
		positionId,
	})),
	userOrganizations: [],
	accountStatus: "active",
});
const recording = (recorderUserId: string, recordingId: string): Recording => ({
	recordingId: recordingId as Recording["recordingId"],
	recorderUserId: recorderUserId as UserId,
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "saved",
	stoppedAt: "2026-12-23T01:00:00Z",
});
const runList = (
	viewer: User,
	users: User[],
	recordings: Recording[],
	positions: Position[] = [],
	roles: Role[] = [],
) =>
	recordingList(
		{
			recordingRepository: {
				listRecordingsByRecorderUserIds: vi.fn().mockResolvedValue(recordings),
				listAllRecordings: vi.fn().mockResolvedValue(recordings),
				findRecordingById: vi.fn(),
				save: vi.fn(),
			},
			userDirectory: {
				listUsersByTenantId: vi.fn().mockResolvedValue(users),
				findUserById: vi.fn(
					async (id) =>
						users.find((candidate) => candidate.userId === id) ?? null,
				),
				listPositionsByTenantId: vi.fn().mockResolvedValue(positions),
				listRolesByTenantId: vi.fn().mockResolvedValue(roles),
				listSuperUserRoles: vi
					.fn()
					.mockResolvedValue(roles.filter((role) => role.tenantId === null)),
			},
		},
		viewer,
	);

describe("recordingList", () => {
	it.each([
		{
			name: "own recording",
			viewer: user("viewer"),
			users: [user("viewer")],
			recordings: [recording("viewer", "own")],
			expected: ["own"],
		},
		{
			name: "higher position in same organization",
			viewer: user("viewer", "tenant-1", [], [["org", "senior"]]),
			users: [
				user("viewer", "tenant-1", [], [["org", "senior"]]),
				user("junior", "tenant-1", [], [["org", "junior"]]),
			],
			recordings: [recording("junior", "junior-recording")],
			positions: [
				{
					positionId: "senior",
					tenantId: "tenant-1" as TenantId,
					positionRank: 5,
				},
				{
					positionId: "junior",
					tenantId: "tenant-1" as TenantId,
					positionRank: 2,
				},
			],
			expected: ["junior-recording"],
		},
		{
			name: "cross organization permission",
			viewer: user("viewer", "tenant-1", ["cross"]),
			users: [user("viewer"), user("other-org")],
			recordings: [recording("other-org", "cross-recording")],
			roles: [
				{
					roleId: "cross",
					roleKind: "tenantDefined",
					tenantId: "tenant-1" as TenantId,
					roleName: "Cross",
					permissionCodes: ["viewAcrossOrganizations"],
				} as Role,
			],
			expected: ["cross-recording"],
		},
		{
			name: "SuperAdmin",
			viewer: user("viewer", "tenant-1", ["super"]),
			users: [user("viewer"), user("other", "tenant-2")],
			recordings: [recording("other", "all-recording")],
			roles: [
				{
					roleId: "super",
					roleKind: "superUser",
					tenantId: null,
					roleName: "SuperAdmin",
					permissionCodes: ["viewAcrossOrganizations"],
				} as Role,
			],
			expected: ["all-recording"],
		},
		{
			name: "unrelated recording",
			viewer: user("viewer"),
			users: [user("viewer"), user("other")],
			recordings: [recording("other", "hidden")],
			expected: [],
		},
	])(
		"returns $name only",
		async ({
			viewer,
			users,
			recordings,
			positions = [],
			roles = [],
			expected,
		}) => {
			const result = await runList(viewer, users, recordings, positions, roles);
			expect(result.map((item) => item.recordingId)).toEqual(expected);
		},
	);

	it("keeps an orphan recorder's recording visible only to the recorder", async () => {
		const orphanRecording = recording("missing", "orphan");
		const result = await recordingList(
			{
				recordingRepository: {
					listRecordingsByRecorderUserIds: vi
						.fn()
						.mockResolvedValue([orphanRecording]),
					listAllRecordings: vi.fn().mockResolvedValue([]),
					findRecordingById: vi.fn(),
					save: vi.fn(),
				},
				userDirectory: {
					listUsersByTenantId: vi.fn().mockResolvedValue([user("viewer")]),
					findUserById: vi.fn().mockResolvedValue(null),
					listPositionsByTenantId: vi.fn().mockResolvedValue([]),
					listRolesByTenantId: vi.fn().mockResolvedValue([]),
					listSuperUserRoles: vi.fn().mockResolvedValue([]),
				},
			},
			user("viewer"),
		);
		expect(result).toEqual([]);
	});
});
