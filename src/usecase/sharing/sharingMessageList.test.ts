import { describe, expect, it } from "vitest";
import type { SharingMessage } from "../../domain/sharing/SharingMessage";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import { sharingMessageList } from "./sharingMessageList";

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
	sharingMode: "chat",
	sharingMethod: "newScreenShare",
	startedAt: "2026-12-23T09:00:00Z",
	endedAt: null,
};
const messages: SharingMessage[] = [
	{
		workSharingSessionId: "session-1",
		speaker: "ai",
		messageText: "second",
		spokenAt: "2026-12-23T10:01:00Z",
	},
	{
		workSharingSessionId: "session-1",
		speaker: "user",
		messageText: "first",
		spokenAt: "2026-12-23T10:00:00Z",
	},
];
describe("sharingMessageList", () => {
	it("covers notFound, notRecipient and ascending success", async () => {
		const cases = [
			{
				name: "notFound session",
				setup: { storedSession: null, storedRequest: request },
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "notFound" },
			},
			{
				name: "notFound request",
				setup: { storedSession: session, storedRequest: null },
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "notFound" },
			},
			{
				name: "notRecipient",
				setup: {
					storedSession: session,
					storedRequest: { ...request, recipientUserId: "other" },
				},
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "notRecipient" },
			},
			{
				name: "ok",
				setup: {
					storedSession: session,
					storedRequest: request,
					listed: messages,
				},
				input: { viewer, workSharingSessionId: "session-1" },
				expected: { status: "ok", messages: [messages[1], messages[0]] },
			},
		] as const;
		for (const c of cases) {
			const listed: string[] = [];
			const result = await sharingMessageList(
				{
					workSharingSessionRepository: {
						findWorkSharingSessionById: async () => c.setup.storedSession,
					},
					workSharingRequestRepository: {
						findWorkSharingRequestById: async () => c.setup.storedRequest,
					},
					sharingMessageRepository: {
						listSharingMessagesBySessionId: async (input: {
							workSharingSessionId: string;
						}) => {
							listed.push(input.workSharingSessionId);
							return "listed" in c.setup ? c.setup.listed : [];
						},
					},
				} as never,
				c.input,
			);
			expect(result).toEqual(c.expected);
			expect(listed.length).toBe(c.name === "ok" ? 1 : 0);
		}
	});
});
