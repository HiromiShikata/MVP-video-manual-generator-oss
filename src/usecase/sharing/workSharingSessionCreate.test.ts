import { describe, expect, it } from "vitest";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { WorkSharingSession } from "../../domain/sharing/WorkSharingSession";
import type { User } from "../../domain/user/User";
import { WorkSharingRequestAlreadyHasSessionError } from "./sharingPorts";
import { workSharingSessionCreate } from "./workSharingSessionCreate";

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
describe("workSharingSessionCreate", () => {
	it("covers lookup, authorization, limit and success", async () => {
		const cases = [
			{
				name: "notFound",
				setup: { stored: null, storedSession: null, usage: "counted" },
				input: {
					viewer,
					workSharingRequestId: "request-1",
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				},
				expected: { status: "notFound" },
			},
			{
				name: "notRecipient",
				setup: {
					stored: { ...request, recipientUserId: "other" },
					storedSession: null,
					usage: "counted",
				},
				input: {
					viewer,
					workSharingRequestId: "request-1",
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				},
				expected: { status: "notRecipient" },
			},
			{
				name: "limitReached",
				setup: {
					stored: request,
					storedSession: null,
					usage: "limitReached",
				},
				input: {
					viewer,
					workSharingRequestId: "request-1",
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				},
				expected: { status: "limitReached" },
			},
			{
				name: "save conflict",
				setup: {
					stored: request,
					storedSession: null,
					usage: "counted",
					conflictOnSave: true,
				},
				input: {
					viewer,
					workSharingRequestId: "request-1",
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				},
				expected: { status: "alreadyStarted" },
			},
			{
				name: "existing session",
				setup: {
					stored: request,
					storedSession: {
						workSharingSessionId: "session-1",
						workSharingRequestId: "request-1",
						sharingMode: "chat",
						sharingMethod: "replayRecording",
						startedAt: "2026-12-23T09:30:00Z",
						endedAt: "2026-12-23T09:45:00Z",
					},
					usage: "counted",
				},
				input: {
					viewer,
					workSharingRequestId: "request-1",
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				},
				expected: {
					status: "existing",
					session: {
						workSharingSessionId: "session-1",
						workSharingRequestId: "request-1",
						sharingMode: "chat",
						sharingMethod: "replayRecording",
						startedAt: "2026-12-23T09:30:00Z",
						endedAt: "2026-12-23T09:45:00Z",
					},
				},
			},
			{
				name: "started",
				setup: { stored: request, storedSession: null, usage: "counted" },
				input: {
					viewer,
					workSharingRequestId: "request-1",
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				},
				expected: { status: "started" },
			},
		] as const;
		for (const c of cases) {
			const consumed: {
				userId: string;
				operation: string;
				occurredAt: string;
			}[] = [];
			const saved: WorkSharingSession[] = [];
			const storedSessions: WorkSharingSession[] = [];
			const deleted: string[] = [];
			const now = () => "2026-12-23T10:00:00Z";
			const result = await workSharingSessionCreate(
				{
					workSharingRequestRepository: {
						findWorkSharingRequestById: async () => c.setup.stored,
					},
					workSharingSessionRepository: {
						findWorkSharingSessionByWorkSharingRequestId: async () =>
							c.setup.storedSession ?? null,
						saveWorkSharingSession: async (s: WorkSharingSession) => {
							if (
								storedSessions.some(
									(session) =>
										session.workSharingRequestId === s.workSharingRequestId,
								) ||
								("conflictOnSave" in c.setup && c.setup.conflictOnSave)
							)
								throw new WorkSharingRequestAlreadyHasSessionError();
							storedSessions.push(s);
							saved.push(s);
						},
						deleteWorkSharingSession: async ({
							workSharingSessionId,
						}: {
							workSharingSessionId: string;
						}) => {
							deleted.push(workSharingSessionId);
							const index = storedSessions.findIndex(
								(session) =>
									session.workSharingSessionId === workSharingSessionId,
							);
							if (index >= 0) storedSessions.splice(index, 1);
						},
					},
					consumeDailyOperation: async (input: (typeof consumed)[number]) => {
						consumed.push(input);
						return {
							status: c.setup.usage,
							usageCount: {
								userId: "recipient",
								usageDayJst: "2026-12-23",
								countedOperationCount: 10,
								dailyLimit: 10,
							},
						};
					},
					now,
				} as never,
				c.input,
			);
			expect(result).toEqual(c.expected);
			expect(consumed.length).toBe(
				c.name === "notFound" ||
					c.name === "notRecipient" ||
					c.name === "existing session" ||
					c.name === "save conflict"
					? 0
					: 1,
			);
			expect(saved.length).toBe(
				c.name === "started" || c.name === "limitReached" ? 1 : 0,
			);
			expect(deleted).toEqual(
				c.name === "limitReached" ? [saved[0]?.workSharingSessionId] : [],
			);
			expect(storedSessions.length).toBe(c.name === "started" ? 1 : 0);
			if (c.name === "started")
				expect(saved[0]).toMatchObject({
					workSharingRequestId: "request-1",
					sharingMode: "chat",
					sharingMethod: "replayRecording",
					startedAt: "2026-12-23T10:00:00Z",
					endedAt: null,
				});
			if (c.name === "existing session")
				expect(result).toEqual({
					status: "existing",
					session: c.setup.storedSession,
				});
		}
	});
});
