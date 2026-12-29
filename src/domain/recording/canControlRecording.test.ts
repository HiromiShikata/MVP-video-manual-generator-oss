import { describe, expect, it } from "vitest";
import type { AccountStatus, User } from "../user/User";
import { canControlRecording } from "./canControlRecording";
import type { Recording } from "./Recording";

const recording: Recording = {
	recordingId: "recording-1" as Recording["recordingId"],
	recorderUserId: "recorder" as Recording["recorderUserId"],
	startedAt: "2026-12-23T00:00:00Z",
	recordingStatus: "recording",
	stoppedAt: null,
};
const stoppedAccountStatus: AccountStatus = "stopped";
const viewer = (
	userId: string,
	accountStatus: User["accountStatus"] = "active",
): User => ({
	userId: userId as User["userId"],
	tenantId: "tenant-1" as User["tenantId"],
	displayName: userId,
	loginEmail: `${userId}@example.com`,
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus,
});

describe("recording control", () => {
	it.each([
		{ viewerUserId: "recorder", expected: true },
		{ viewerUserId: "other-user", expected: false },
		{
			viewerUserId: "recorder",
			accountStatus: stoppedAccountStatus,
			expected: false,
		},
	])(
		"returns $expected for the viewer",
		({ viewerUserId, accountStatus, expected }) => {
			expect(
				canControlRecording({
					viewer: viewer(viewerUserId, accountStatus),
					recording,
				}),
			).toBe(expected);
		},
	);
});
