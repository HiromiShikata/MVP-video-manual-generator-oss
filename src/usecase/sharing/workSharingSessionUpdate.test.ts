import { describe, expect, it } from "vitest";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import { workSharingSessionUpdate } from "./workSharingSessionUpdate";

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
	startedAt: "2026-12-23T09:00:00Z",
	endedAt: null,
};
describe("workSharingSessionUpdate", () => {
	it("covers all end statuses and request status rule", async () => {
		const cases = [
			{
				name: "notFound session",
				setup: { storedSession: null, storedRequest: request },
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "notFound" },
				requestSaves: 0,
			},
			{
				name: "notFound request",
				setup: { storedSession: session, storedRequest: null },
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "notFound" },
				requestSaves: 0,
			},
			{
				name: "notRecipient",
				setup: {
					storedSession: session,
					storedRequest: { ...request, recipientUserId: "other" },
				},
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "notRecipient" },
				requestSaves: 0,
			},
			{
				name: "alreadyEnded",
				setup: {
					storedSession: { ...session, endedAt: "2026-12-23T09:30:00Z" },
					storedRequest: request,
				},
				input: { viewer, workSharingSessionId: "session-1" },
				expected: {
					status: "ended",
					session: { ...session, endedAt: "2026-12-23T09:30:00Z" },
				},
				requestSaves: 0,
			},
			{
				name: "endedBeforeStarted",
				setup: {
					storedSession: { ...session, startedAt: "2026-12-23T11:00:00Z" },
					storedRequest: request,
				},
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "endedBeforeStarted" },
				requestSaves: 0,
			},
			{
				name: "unanswered becomes shared",
				setup: { storedSession: session, storedRequest: request },
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "ended" },
				requestSaves: 1,
			},
			{
				name: "shared unchanged",
				setup: {
					storedSession: session,
					storedRequest: { ...request, requestStatus: "shared" },
				},
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "ended" },
				requestSaves: 0,
			},
			{
				name: "manualReviewRequested unchanged",
				setup: {
					storedSession: session,
					storedRequest: { ...request, requestStatus: "manualReviewRequested" },
				},
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "ended" },
				requestSaves: 0,
			},
		] as const;
		for (const c of cases) {
			const sessionSaves: unknown[] = [];
			const requestSaves: unknown[] = [];
			const result = await workSharingSessionUpdate(
				{
					workSharingSessionRepository: {
						findWorkSharingSessionById: async () => c.setup.storedSession,
						saveWorkSharingSession: async (s: unknown) => sessionSaves.push(s),
					},
					workSharingRequestRepository: {
						findWorkSharingRequestById: async () => c.setup.storedRequest,
						saveWorkSharingRequest: async (r: unknown) => requestSaves.push(r),
					},
					now: () => "2026-12-23T10:00:00Z",
				} as never,
				c.input,
			);
			expect(result).toEqual(c.expected);
			expect(sessionSaves.length).toBe(
				c.name === "alreadyEnded" ? 0 : c.expected.status === "ended" ? 1 : 0,
			);
			expect(requestSaves.length).toBe(c.requestSaves);
			if (c.requestSaves)
				expect(requestSaves[0]).toMatchObject({ requestStatus: "shared" });
		}
	});
});
