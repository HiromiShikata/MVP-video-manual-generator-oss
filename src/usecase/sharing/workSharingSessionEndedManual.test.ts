import { describe, expect, it } from "vitest";
import type { UserId } from "../../domain/shared/ids";
import type { User } from "../../domain/user/User";
import { workSharingSessionUpdate } from "./workSharingSessionUpdate";

const viewer = { userId: "user-1" as UserId, accountStatus: "active" } as User;

const createFakes = (endedAt: string | null) => {
	const started: string[] = [];
	const backgroundTasks: Promise<unknown>[] = [];
	const session = {
		workSharingSessionId: "session-1",
		workSharingRequestId: "request-1",
		sharingMode: "chat" as const,
		sharingMethod: "newScreenShare" as const,
		startedAt: "2026-12-26T01:00:00Z",
		endedAt,
	};
	const request = {
		workSharingRequestId: "request-1",
		recipientUserId: "user-1",
		workId: "work-9",
		deliveredAt: "2026-12-25T01:00:00Z",
		estimatedRequiredMinutes: 30,
		requestStatus: "shared" as const,
	};
	return {
		started,
		backgroundTasks,
		deps: {
			workSharingRequestRepository: {
				findWorkSharingRequestById: async () => request,
				listWorkSharingRequestsByRecipientUserId: async () => [],
				saveWorkSharingRequest: async () => {},
			},
			workSharingSessionRepository: {
				findWorkSharingSessionById: async () => session,
				findWorkSharingSessionByWorkSharingRequestId: async () => session,
				saveWorkSharingSession: async () => {},
				deleteWorkSharingSession: async () => {},
			},
			onWorkSharingSessionEnded: async (input: {
				workId: string;
				requestedByUserId: UserId;
			}) => {
				started.push(`${input.workId}:${input.requestedByUserId}`);
				return { status: "ok" };
			},
			runInBackground: (task: Promise<unknown>) => {
				backgroundTasks.push(task);
			},
			now: () => "2026-12-26T02:00:00Z" as never,
		},
	};
};

describe("workSharingSessionUpdate starts manual generation", () => {
	it.each([
		{
			name: "a session ended now starts generation for its work in the background",
			endedAt: null,
			expectedStarted: ["work-9:user-1"],
		},
		{
			name: "a session that was already ended does not start generation again",
			endedAt: "2026-12-26T01:30:00Z",
			expectedStarted: [],
		},
	])("$name", async ({ endedAt, expectedStarted }) => {
		const fakes = createFakes(endedAt);
		const result = await workSharingSessionUpdate(fakes.deps as never, {
			viewer,
			workSharingSessionId: "session-1",
		});
		expect(result.status).toBe("ended");
		expect(fakes.backgroundTasks.length).toBe(expectedStarted.length);
		await Promise.all(fakes.backgroundTasks);
		expect(fakes.started).toEqual(expectedStarted);
	});
});
