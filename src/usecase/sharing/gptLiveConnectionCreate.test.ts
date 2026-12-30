import { describe, expect, it } from "vitest";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import { gptLiveConnectionCreate } from "./gptLiveConnectionCreate";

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
	requestStatus: "shared",
};
const session: WorkSharingSession = {
	workSharingSessionId: "session-1",
	workSharingRequestId: "request-1",
	sharingMode: "voice",
	sharingMethod: "newScreenShare",
	startedAt: "2026-12-23T09:00:00Z",
	endedAt: null,
};
describe("gptLiveConnectionCreate", () => {
	it("covers every status without usage counting", async () => {
		const cases = [
			{
				name: "notFound session",
				setup: { storedSession: null, storedRequest: request },
				input: { viewer, workSharingSessionId: "session-1", offerSdp: "offer" },
				expected: { status: "notFound" },
			},
			{
				name: "notFound request",
				setup: { storedSession: session, storedRequest: null },
				input: { viewer, workSharingSessionId: "session-1", offerSdp: "offer" },
				expected: { status: "notFound" },
			},
			{
				name: "notRecipient",
				setup: {
					storedSession: session,
					storedRequest: { ...request, recipientUserId: "other" },
				},
				input: { viewer, workSharingSessionId: "session-1", offerSdp: "offer" },
				expected: { status: "notRecipient" },
			},
			{
				name: "sessionEnded",
				setup: {
					storedSession: { ...session, endedAt: "2026-12-23T10:00:00Z" },
					storedRequest: request,
				},
				input: { viewer, workSharingSessionId: "session-1", offerSdp: "offer" },
				expected: { status: "sessionEnded" },
			},
			{
				name: "invalidOffer",
				setup: { storedSession: session, storedRequest: request },
				input: { viewer, workSharingSessionId: "session-1", offerSdp: "  " },
				expected: { status: "invalidOffer" },
			},
			{
				name: "ok",
				setup: { storedSession: session, storedRequest: request },
				input: { viewer, workSharingSessionId: "session-1", offerSdp: "v=0" },
				expected: { status: "ok", answerSdp: "answer" },
			},
		] as const;
		for (const c of cases) {
			const connected: string[] = [];
			const consumed: unknown[] = [];
			const result = await gptLiveConnectionCreate(
				{
					workSharingSessionRepository: {
						findWorkSharingSessionById: async () => c.setup.storedSession,
					},
					workSharingRequestRepository: {
						findWorkSharingRequestById: async () => c.setup.storedRequest,
					},
					sharingMessageRepository: {},
					consumeDailyOperation: async (x: unknown) => {
						consumed.push(x);
						return { status: "counted", usageCount: {} as never };
					},
					gptLiveGateway: {
						createConnection: async (x: { offerSdp: string }) => {
							connected.push(x.offerSdp);
							return { answerSdp: "answer" };
						},
					},
				} as never,
				c.input,
			);
			expect(result).toEqual(c.expected);
			expect(connected.length).toBe(c.expected.status === "ok" ? 1 : 0);
			expect(consumed).toEqual([]);
		}
	});
});
