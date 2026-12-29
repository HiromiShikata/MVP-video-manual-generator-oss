import { describe, expect, it } from "vitest";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import { workSharingSessionGet } from "./workSharingSessionGet";

const viewer: User = {
	userId: "recipient" as User["userId"],
	tenantId: "tenant" as User["tenantId"],
	displayName: "Recipient",
	loginEmail: "r@x.test",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus: "active",
};
const request: WorkSharingRequest = {
	workSharingRequestId: "request-1",
	recipientUserId: "recipient",
	workId: "work-1",
	deliveredAt: "2026-12-23T09:00:00Z",
	estimatedRequiredMinutes: 10,
	requestStatus: "unanswered",
};
const session: WorkSharingSession = {
	workSharingSessionId: "session-1",
	workSharingRequestId: "request-1",
	sharingMode: "voice",
	sharingMethod: "newScreenShare",
	startedAt: "2026-12-23T09:30:00Z",
	endedAt: null,
};

describe("workSharingSessionGet", () => {
	it.each([
		{
			name: "missing request",
			storedRequest: null,
			storedSession: session,
			viewer,
			expected: { status: "notFound" },
		},
		{
			name: "missing session",
			storedRequest: request,
			storedSession: null,
			viewer,
			expected: { status: "notFound" },
		},
		{
			name: "different recipient",
			storedRequest: { ...request, recipientUserId: "other" },
			storedSession: session,
			viewer,
			expected: { status: "notRecipient" },
		},
		{
			name: "inactive recipient",
			storedRequest: request,
			storedSession: session,
			viewer: { ...viewer, accountStatus: "stopped" as const },
			expected: { status: "notRecipient" },
		},
		{
			name: "recipient with session",
			storedRequest: request,
			storedSession: session,
			viewer,
			expected: { status: "ok", session },
		},
	] as const)(
		"returns $name",
		async ({ storedRequest, storedSession, viewer, expected }) => {
			const result = await workSharingSessionGet(
				{
					workSharingRequestRepository: {
						findWorkSharingRequestById: async () => storedRequest,
					},
					workSharingSessionRepository: {
						findWorkSharingSessionByWorkSharingRequestId: async () =>
							storedSession,
					},
				} as never,
				{ viewer, workSharingRequestId: "request-1" },
			);
			expect(result).toEqual(expected);
		},
	);
});
