import { describe, expect, it } from "vitest";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import { sharingMessageCreate } from "./sharingMessageCreate";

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
describe("sharingMessageCreate", () => {
	it("covers every status and records save outside the fake", async () => {
		const cases = [
			{
				name: "notFound session",
				setup: { storedSession: null, storedRequest: request },
				input: {
					viewer,
					workSharingSessionId: "session-1",
					speaker: "user",
					messageText: "hello",
				},
				expected: { status: "notFound" },
			},
			{
				name: "notFound request",
				setup: { storedSession: session, storedRequest: null },
				input: {
					viewer,
					workSharingSessionId: "session-1",
					speaker: "user",
					messageText: "hello",
				},
				expected: { status: "notFound" },
			},
			{
				name: "notRecipient",
				setup: {
					storedSession: session,
					storedRequest: { ...request, recipientUserId: "other" },
				},
				input: {
					viewer,
					workSharingSessionId: "session-1",
					speaker: "user",
					messageText: "hello",
				},
				expected: { status: "notRecipient" },
			},
			{
				name: "sessionEnded",
				setup: {
					storedSession: { ...session, endedAt: "2026-12-23T10:00:00Z" },
					storedRequest: request,
				},
				input: {
					viewer,
					workSharingSessionId: "session-1",
					speaker: "user",
					messageText: "hello",
				},
				expected: { status: "sessionEnded" },
			},
			{
				name: "emptyMessage",
				setup: { storedSession: session, storedRequest: request },
				input: {
					viewer,
					workSharingSessionId: "session-1",
					speaker: "user",
					messageText: " \n ",
				},
				expected: { status: "emptyMessage" },
			},
			{
				name: "created",
				setup: { storedSession: session, storedRequest: request },
				input: {
					viewer,
					workSharingSessionId: "session-1",
					speaker: "user",
					messageText: "hello",
				},
				expected: { status: "created" },
			},
		] as const;
		for (const c of cases) {
			const saved: unknown[] = [];
			const result = await sharingMessageCreate(
				{
					workSharingSessionRepository: {
						findWorkSharingSessionById: async () => c.setup.storedSession,
					},
					workSharingRequestRepository: {
						findWorkSharingRequestById: async () => c.setup.storedRequest,
					},
					sharingMessageRepository: {
						saveSharingMessage: async (m: unknown) => saved.push(m),
					},
					now: () => "2026-12-23T10:00:00Z",
				} as never,
				c.input,
			);
			const expected =
				c.expected.status === "created" && result.status === "created"
					? { status: "created", message: result.message }
					: c.expected;
			expect(result).toEqual(expected);
			expect(saved.length).toBe(c.expected.status === "created" ? 1 : 0);
			if (c.expected.status === "created" && result.status === "created")
				expect(saved[0]).toEqual({
					workSharingSessionId: "session-1",
					speaker: "user",
					messageText: "hello",
					spokenAt: "2026-12-23T10:00:00Z",
				});
		}
	});
});
