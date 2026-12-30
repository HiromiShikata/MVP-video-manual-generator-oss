import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "../domain/user/User";
import { handleSharingRoute } from "./sharingRoutes";

const cases = vi.hoisted(() => ({
	list: vi.fn(),
	get: vi.fn(),
	createSession: vi.fn(),
	getSession: vi.fn(),
	listMessages: vi.fn(),
	createMessage: vi.fn(),
	updateSession: vi.fn(),
	createConnection: vi.fn(),
	aiReply: vi.fn(),
}));
vi.mock("../usecase/sharing/workSharingRequestList", () => ({
	workSharingRequestList: cases.list,
}));
vi.mock("../usecase/sharing/workSharingRequestGet", () => ({
	workSharingRequestGet: cases.get,
}));
vi.mock("../usecase/sharing/workSharingSessionCreate", () => ({
	workSharingSessionCreate: cases.createSession,
}));
vi.mock("../usecase/sharing/workSharingSessionGet", () => ({
	workSharingSessionGet: cases.getSession,
}));
vi.mock("../usecase/sharing/sharingMessageList", () => ({
	sharingMessageList: cases.listMessages,
}));
vi.mock("../usecase/sharing/sharingMessageCreate", () => ({
	sharingMessageCreate: cases.createMessage,
}));
vi.mock("../usecase/sharing/workSharingSessionUpdate", () => ({
	workSharingSessionUpdate: cases.updateSession,
}));
vi.mock("../usecase/sharing/gptLiveConnectionCreate", () => ({
	gptLiveConnectionCreate: cases.createConnection,
}));
vi.mock("../usecase/sharing/sharingAiReplyCreate", () => ({
	sharingAiReplyCreate: cases.aiReply,
}));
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
const deps = {
	workSharingRequestRepository: {},
	workSharingSessionRepository: {},
	sharingMessageRepository: {},
	consumeDailyOperation: vi.fn(),
	gptLiveGateway: {},
	runInBackground: vi.fn(),
	now: () => "2026-12-23T10:00:00Z",
} as never;
const json = (
	path: string,
	method = "POST",
	body: unknown = path.endsWith("/sessions")
		? { sharingMode: "voice", sharingMethod: "newScreenShare" }
		: path.includes("gpt-live")
			? { offerSdp: "offer" }
			: path.endsWith("messages")
				? { messageText: "hello" }
				: undefined,
) =>
	new Request(`https://example.test${path}`, {
		method,
		body: body === undefined ? undefined : JSON.stringify(body),
		headers:
			body === undefined ? undefined : { "content-type": "application/json" },
	});
const response = async (r: Response) => ({
	status: r.status,
	body: await r.json(),
});
describe("handleSharingRoute", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		cases.list.mockResolvedValue([]);
		cases.get.mockResolvedValue({ status: "ok", request: {} });
		cases.createSession.mockResolvedValue({ status: "started", session: {} });
		cases.getSession.mockResolvedValue({ status: "ok", session: {} });
		cases.listMessages.mockResolvedValue({ status: "ok", messages: [] });
		cases.createMessage.mockResolvedValue({ status: "created", message: {} });
		cases.updateSession.mockResolvedValue({ status: "ended", session: {} });
		cases.createConnection.mockResolvedValue({
			status: "ok",
			answerSdp: "answer",
		});
		cases.aiReply.mockResolvedValue({ status: "notChatSession" });
	});

	it.each([
		{
			name: "returns the session",
			result: {
				status: "ok",
				session: {
					workSharingSessionId: "session-1",
					workSharingRequestId: "request-1",
					sharingMode: "voice",
					sharingMethod: "newScreenShare",
					startedAt: "2026-12-23T09:30:00Z",
					endedAt: null,
				},
			},
			status: 200,
		},
		{ name: "maps notFound", result: { status: "notFound" }, status: 404 },
		{
			name: "maps notRecipient",
			result: { status: "notRecipient" },
			status: 403,
		},
	])("$name for GET session", async ({ result, status }) => {
		cases.getSession.mockResolvedValue(result);
		const actual = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-requests/request-1/sessions", "GET"),
				deps,
				async () => viewer,
			)) as Response,
		);
		expect(actual.status).toBe(status);
		if (status === 200) expect(actual.body).toEqual(result.session);
		else expect(actual.body).toEqual({ error: result.status });
		expect(cases.getSession).toHaveBeenCalledWith(deps, {
			viewer,
			workSharingRequestId: "request-1",
		});
	});

	it("returns 401 for an unauthenticated GET session request", async () => {
		const actual = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-requests/request-1/sessions", "GET"),
				deps,
				async () => null,
			)) as Response,
		);
		expect(actual).toEqual({ status: 401, body: { error: "unauthorized" } });
	});

	it("asks the AI for its opening text when a chat session starts", async () => {
		cases.createSession.mockResolvedValue({
			status: "started",
			session: { workSharingSessionId: "session-1", sharingMode: "chat" },
		});
		const result = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-requests/request-1/sessions", "POST", {
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				}),
				deps,
				async () => viewer,
			)) as Response,
		);
		expect(result.status).toBe(201);
		expect(cases.aiReply).toHaveBeenCalledWith(deps, {
			viewer,
			workSharingSessionId: "session-1",
		});
	});

	it("does not ask the AI for text when a voice session starts", async () => {
		cases.createSession.mockResolvedValue({
			status: "started",
			session: { workSharingSessionId: "session-1", sharingMode: "voice" },
		});
		await handleSharingRoute(
			json("/api/work-sharing-requests/request-1/sessions", "POST", {
				sharingMode: "voice",
				sharingMethod: "newScreenShare",
			}),
			deps,
			async () => viewer,
		);
		expect(cases.aiReply).not.toHaveBeenCalled();
	});

	it("returns an existing session with 200 without starting it again", async () => {
		const existingSession = {
			workSharingSessionId: "session-1",
			workSharingRequestId: "request-1",
			sharingMode: "chat",
			sharingMethod: "replayRecording",
			startedAt: "2026-12-23T09:30:00Z",
			endedAt: "2026-12-23T09:45:00Z",
		};
		cases.createSession.mockResolvedValue({
			status: "existing",
			session: existingSession,
		});
		const result = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-requests/request-1/sessions"),
				deps,
				async () => viewer,
			)) as Response,
		);
		expect(result).toEqual({ status: 200, body: existingSession });
		expect(cases.aiReply).not.toHaveBeenCalled();
	});

	it("does not start a background task when a voice session starts", async () => {
		cases.createSession.mockResolvedValue({
			status: "started",
			session: { workSharingSessionId: "session-1", sharingMode: "voice" },
		});
		const runInBackground = vi.fn();

		await handleSharingRoute(
			json("/api/work-sharing-requests/request-1/sessions", "POST", {
				sharingMode: "voice",
				sharingMethod: "newScreenShare",
			}),
			{ ...(deps as object), runInBackground } as never,
			async () => viewer,
		);

		expect(runInBackground).not.toHaveBeenCalled();
	});

	it("logs a rejected opening reply and keeps the started chat session response", async () => {
		const error = new Error("writer failed");
		cases.createSession.mockResolvedValue({
			status: "started",
			session: { workSharingSessionId: "session-1", sharingMode: "chat" },
		});
		cases.aiReply.mockRejectedValue(error);
		const runInBackground = vi.fn();
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		const result = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-requests/request-1/sessions", "POST", {
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				}),
				{ ...(deps as object), runInBackground } as never,
				async () => viewer,
			)) as Response,
		);

		expect(result).toEqual({
			status: 201,
			body: { workSharingSessionId: "session-1", sharingMode: "chat" },
		});
		await expect(runInBackground.mock.calls[0]?.[0]).resolves.toBeUndefined();
		expect(
			consoleError.mock.calls.some(
				(args) =>
					args.some((argument) => String(argument).includes("session-1")) &&
					args.some(
						(argument) =>
							argument === error || String(argument).includes("writer failed"),
					),
			),
		).toBe(true);
	});

	it("asks the AI for its reply after a message is saved and returns the saved message", async () => {
		cases.createMessage.mockResolvedValue({
			status: "created",
			message: { speaker: "user", messageText: "hello" },
		});
		const result = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-sessions/session-1/messages", "POST", {
					messageText: "hello",
				}),
				deps,
				async () => viewer,
			)) as Response,
		);
		expect(result).toEqual({
			status: 201,
			body: { speaker: "user", messageText: "hello" },
		});
		expect(cases.aiReply).toHaveBeenCalledWith(deps, {
			viewer,
			workSharingSessionId: "session-1",
		});
	});

	it("logs a rejected message reply and keeps the saved message response", async () => {
		const error = new Error("writer failed");
		cases.createMessage.mockResolvedValue({
			status: "created",
			message: { speaker: "user", messageText: "hello" },
		});
		cases.aiReply.mockRejectedValue(error);
		const runInBackground = vi.fn();
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		const result = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-sessions/session-1/messages", "POST", {
					messageText: "hello",
				}),
				{ ...(deps as object), runInBackground } as never,
				async () => viewer,
			)) as Response,
		);

		expect(result).toEqual({
			status: 201,
			body: { speaker: "user", messageText: "hello" },
		});
		await expect(runInBackground.mock.calls[0]?.[0]).resolves.toBeUndefined();
		expect(
			consoleError.mock.calls.some(
				(args) =>
					args.some((argument) => String(argument).includes("session-1")) &&
					args.some(
						(argument) =>
							argument === error || String(argument).includes("writer failed"),
					),
			),
		).toBe(true);
	});

	it.each([
		{
			name: "chat session start",
			request: () =>
				json("/api/work-sharing-requests/request-1/sessions", "POST", {
					sharingMode: "chat",
					sharingMethod: "replayRecording",
				}),
			setup: () =>
				cases.createSession.mockResolvedValue({
					status: "started",
					session: { workSharingSessionId: "session-1", sharingMode: "chat" },
				}),
			expectedBody: { workSharingSessionId: "session-1", sharingMode: "chat" },
		},
		{
			name: "saved message",
			request: () =>
				json("/api/work-sharing-sessions/session-1/messages", "POST", {
					messageText: "hello",
				}),
			setup: () =>
				cases.createMessage.mockResolvedValue({
					status: "created",
					message: { speaker: "user", messageText: "hello" },
				}),
			expectedBody: { speaker: "user", messageText: "hello" },
		},
	])(
		"keeps the $name response when the background reply succeeds",
		async (row) => {
			row.setup();
			cases.aiReply.mockResolvedValue({ status: "replied" });
			const runInBackground = vi.fn();
			const consoleError = vi
				.spyOn(console, "error")
				.mockImplementation(() => {});

			const result = await response(
				(await handleSharingRoute(
					row.request(),
					{ ...(deps as object), runInBackground } as never,
					async () => viewer,
				)) as Response,
			);

			expect(result).toEqual({ status: 201, body: row.expectedBody });
			await expect(runInBackground.mock.calls[0]?.[0]).resolves.toEqual({
				status: "replied",
			});
			expect(consoleError).not.toHaveBeenCalled();
		},
	);

	it("returns the saved message without waiting for the AI reply", async () => {
		cases.createMessage.mockResolvedValue({
			status: "created",
			message: { speaker: "user", messageText: "hello" },
		});
		const pendingReply = new Promise<never>(() => undefined);
		cases.aiReply.mockReturnValue(pendingReply);
		const runInBackground = vi.fn();
		const result = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-sessions/session-1/messages", "POST", {
					messageText: "hello",
				}),
				{ ...(deps as object), runInBackground } as never,
				async () => viewer,
			)) as Response,
		);
		expect(result.status).toBe(201);
		expect(runInBackground).toHaveBeenCalledWith(pendingReply);
	});

	it("returns the exact detail response shape", async () => {
		cases.get.mockResolvedValue({
			status: "ok",
			request: {
				workSharingRequestId: "request-1",
				recipientUserId: "recipient",
				workId: "work-1",
				deliveredAt: "2026-12-23T09:00:00Z",
				estimatedRequiredMinutes: 30,
				requestStatus: "unanswered",
				workStatistics: {
					dailyOperationCount: 3,
					dailyMinutes: 30,
					shareOfWorkPercent: 12.5,
				},
				recordingClips: [
					{
						recordingId: "recording-1",
						startOffsetSeconds: 60,
						endOffsetSeconds: 1860,
					},
				],
			},
		});

		const actual = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-requests/request-1", "GET"),
				deps,
				async () => viewer,
			)) as Response,
		);

		expect(actual).toEqual({
			status: 200,
			body: {
				workSharingRequestId: "request-1",
				recipientUserId: "recipient",
				workId: "work-1",
				deliveredAt: "2026-12-23T09:00:00Z",
				estimatedRequiredMinutes: 30,
				requestStatus: "unanswered",
				workStatistics: {
					dailyOperationCount: 3,
					dailyMinutes: 30,
					shareOfWorkPercent: 12.5,
				},
				recordingClips: [
					{
						recordingId: "recording-1",
						startOffsetSeconds: 60,
						endOffsetSeconds: 1860,
					},
				],
			},
		});
	});

	it("does not ask the AI for a reply when the message is rejected", async () => {
		cases.createMessage.mockResolvedValue({ status: "sessionEnded" });
		const result = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-sessions/session-1/messages", "POST", {
					messageText: "hello",
				}),
				deps,
				async () => viewer,
			)) as Response,
		);
		expect(result.status).toBe(409);
		expect(cases.aiReply).not.toHaveBeenCalled();
	});
	it("covers every route, method, mapping, validation and fall-through case", async () => {
		const rows: Array<{
			name: string;
			request: Request;
			expected: number | null;
			expectedBody?: unknown;
			mock?: keyof typeof cases;
			result?: unknown;
			resolve?: () => Promise<User | null>;
		}> = [
			{
				name: "unrelated path",
				request: json("/api/other", "GET"),
				expected: null,
			},
			{
				name: "unauthorized",
				request: json("/api/work-sharing-requests", "GET"),
				resolve: async () => null,
				expected: 401,
			},
			{
				name: "list requests",
				request: json("/api/work-sharing-requests", "GET"),
				expected: 200,
			},
			{
				name: "get request ok",
				request: json("/api/work-sharing-requests/request-1", "GET"),
				expected: 200,
			},
			{
				name: "get request notFound",
				request: json("/api/work-sharing-requests/request-1", "GET"),
				mock: "get",
				result: { status: "notFound" },
				expected: 404,
			},
			{
				name: "get request notRecipient",
				request: json("/api/work-sharing-requests/request-1", "GET"),
				mock: "get",
				result: { status: "notRecipient" },
				expected: 403,
			},
			{
				name: "create session ok",
				request: json("/api/work-sharing-requests/request-1/sessions"),
				expected: 201,
			},
			{
				name: "create session notFound",
				request: json("/api/work-sharing-requests/request-1/sessions"),
				mock: "createSession",
				result: { status: "notFound" },
				expected: 404,
			},
			{
				name: "create session notRecipient",
				request: json("/api/work-sharing-requests/request-1/sessions"),
				mock: "createSession",
				result: { status: "notRecipient" },
				expected: 403,
			},
			{
				name: "create session limitReached",
				request: json("/api/work-sharing-requests/request-1/sessions"),
				mock: "createSession",
				result: { status: "limitReached" },
				expected: 429,
			},
			{
				name: "create session alreadyStarted",
				request: json("/api/work-sharing-requests/request-1/sessions"),
				mock: "createSession",
				result: { status: "alreadyStarted" },
				expected: 409,
				expectedBody: { error: "alreadyStarted" },
			},
			{
				name: "list messages ok",
				request: json("/api/work-sharing-sessions/session-1/messages", "GET"),
				expected: 200,
			},
			{
				name: "list messages notFound",
				request: json("/api/work-sharing-sessions/session-1/messages", "GET"),
				mock: "listMessages",
				result: { status: "notFound" },
				expected: 404,
			},
			{
				name: "list messages notRecipient",
				request: json("/api/work-sharing-sessions/session-1/messages", "GET"),
				mock: "listMessages",
				result: { status: "notRecipient" },
				expected: 403,
			},
			{
				name: "create message ok",
				request: json("/api/work-sharing-sessions/session-1/messages"),
				expected: 201,
			},
			{
				name: "create message empty",
				request: json("/api/work-sharing-sessions/session-1/messages", "POST", {
					messageText: "",
				}),
				mock: "createMessage",
				result: { status: "emptyMessage" },
				expected: 400,
			},
			{
				name: "create message notFound",
				request: json("/api/work-sharing-sessions/session-1/messages"),
				mock: "createMessage",
				result: { status: "notFound" },
				expected: 404,
			},
			{
				name: "create message notRecipient",
				request: json("/api/work-sharing-sessions/session-1/messages"),
				mock: "createMessage",
				result: { status: "notRecipient" },
				expected: 403,
			},
			{
				name: "create message sessionEnded",
				request: json("/api/work-sharing-sessions/session-1/messages"),
				mock: "createMessage",
				result: { status: "sessionEnded" },
				expected: 409,
			},
			{
				name: "end ok",
				request: json("/api/work-sharing-sessions/session-1/end"),
				expected: 200,
			},
			{
				name: "end notFound",
				request: json("/api/work-sharing-sessions/session-1/end"),
				mock: "updateSession",
				result: { status: "notFound" },
				expected: 404,
			},
			{
				name: "end notRecipient",
				request: json("/api/work-sharing-sessions/session-1/end"),
				mock: "updateSession",
				result: { status: "notRecipient" },
				expected: 403,
			},
			{
				name: "end alreadyEnded",
				request: json("/api/work-sharing-sessions/session-1/end"),
				mock: "updateSession",
				result: {
					status: "ended",
					session: {
						workSharingSessionId: "session-1",
						endedAt: "2026-12-23T09:30:00Z",
					},
				},
				expected: 200,
				expectedBody: {
					workSharingSessionId: "session-1",
					endedAt: "2026-12-23T09:30:00Z",
				},
			},
			{
				name: "end endedBeforeStarted",
				request: json("/api/work-sharing-sessions/session-1/end"),
				mock: "updateSession",
				result: { status: "endedBeforeStarted" },
				expected: 409,
			},
			{
				name: "gpt ok",
				request: json(
					"/api/work-sharing-sessions/session-1/gpt-live-connection",
				),
				expected: 200,
			},
			{
				name: "gpt notFound",
				request: json(
					"/api/work-sharing-sessions/session-1/gpt-live-connection",
				),
				mock: "createConnection",
				result: { status: "notFound" },
				expected: 404,
			},
			{
				name: "gpt notRecipient",
				request: json(
					"/api/work-sharing-sessions/session-1/gpt-live-connection",
				),
				mock: "createConnection",
				result: { status: "notRecipient" },
				expected: 403,
			},
			{
				name: "gpt sessionEnded",
				request: json(
					"/api/work-sharing-sessions/session-1/gpt-live-connection",
				),
				mock: "createConnection",
				result: { status: "sessionEnded" },
				expected: 409,
			},
			{
				name: "gpt invalidOffer",
				request: json(
					"/api/work-sharing-sessions/session-1/gpt-live-connection",
					"POST",
					{ offerSdp: "" },
				),
				mock: "createConnection",
				result: { status: "invalidOffer" },
				expected: 400,
			},
			{
				name: "malformed JSON",
				request: json(
					"/api/work-sharing-requests/request-1/sessions",
					"POST",
					"{",
				),
				expected: 400,
			},
			{
				name: "unknown sharing enum",
				request: json("/api/work-sharing-requests/request-1/sessions", "POST", {
					sharingMode: "bad",
					sharingMethod: "newScreenShare",
				}),
				expected: 400,
			},
			{
				name: "unknown sharing method",
				request: json("/api/work-sharing-requests/request-1/sessions", "POST", {
					sharingMode: "voice",
					sharingMethod: "bad",
				}),
				expected: 400,
			},
			{
				name: "other method",
				request: json("/api/work-sharing-requests", "PATCH"),
				expected: 405,
			},
		] as const;
		for (const row of rows) {
			if (row.mock) cases[row.mock].mockResolvedValue(row.result);
			const result = await handleSharingRoute(
				row.request,
				deps,
				row.resolve ?? (async () => viewer),
			);
			if (row.expected === null) expect(result).toBeNull();
			else {
				const actual = await response(result as Response);
				expect(actual).toMatchObject({ status: row.expected });
				if (row.expectedBody !== undefined)
					expect(actual.body).toEqual(row.expectedBody);
			}
		}
	});
});

describe("sharing AI reply background failures", () => {
	it.each([
		{
			name: "chat session opening text",
			request: () =>
				json("/api/work-sharing-requests/request-1/sessions", "POST", {
					sharingMode: "chat",
					sharingMethod: "newScreenShare",
				}),
			setup: () =>
				cases.createSession.mockResolvedValue({
					status: "started",
					session: { workSharingSessionId: "session-1", sharingMode: "chat" },
				}),
			saved: { workSharingSessionId: "session-1", sharingMode: "chat" },
		},
		{
			name: "saved user message reply",
			request: () =>
				json("/api/work-sharing-sessions/session-1/messages", "POST", {
					messageText: "hello",
				}),
			setup: () =>
				cases.createMessage.mockResolvedValue({
					status: "created",
					message: { speaker: "user", messageText: "hello" },
				}),
			saved: { speaker: "user", messageText: "hello" },
		},
	])(
		"returns the successful response and logs a rejected AI task for $name",
		async ({ request, setup, saved }) => {
			setup();
			cases.aiReply.mockRejectedValue(new Error("writer failed"));
			const runInBackground = vi.fn((task: Promise<unknown>) => task);
			const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
			const result = await response(
				(await handleSharingRoute(
					request(),
					{ ...(deps as object), runInBackground } as never,
					async () => viewer,
				)) as Response,
			);
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(result).toEqual({ status: 201, body: saved });
			expect(
				errorSpy.mock.calls.some(
					(args) =>
						args.some((value) => String(value).includes("session-1")) &&
						args.some((value) => String(value).includes("writer failed")),
				),
			).toBe(true);
			errorSpy.mockRestore();
		},
	);

	it("does not log when the AI reply task succeeds", async () => {
		cases.createMessage.mockResolvedValue({
			status: "created",
			message: { speaker: "user", messageText: "hello" },
		});
		cases.aiReply.mockResolvedValue({ status: "created" });
		const runInBackground = vi.fn((task: Promise<unknown>) => task);
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const result = await response(
			(await handleSharingRoute(
				json("/api/work-sharing-sessions/session-1/messages", "POST", {
					messageText: "hello",
				}),
				{ ...(deps as object), runInBackground } as never,
				async () => viewer,
			)) as Response,
		);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(result).toEqual({
			status: 201,
			body: { speaker: "user", messageText: "hello" },
		});
		expect(errorSpy).not.toHaveBeenCalled();
		errorSpy.mockRestore();
	});
});

describe("encoded sharing route IDs", () => {
	const requestId = "work-1:worker-a:2026-12-24T00:00:00Z";
	const encodedRequestId = encodeURIComponent(requestId);
	const sessionId = "session-1:worker-a:2026-12-24T00:00:00Z";
	const encodedSessionId = encodeURIComponent(sessionId);

	it.each([
		{
			name: "gets a sharing request",
			plainPath: `/api/work-sharing-requests/${requestId}`,
			encodedPath: `/api/work-sharing-requests/${encodedRequestId}`,
			method: "GET",
			mock: "get" as const,
			result: { status: "ok", request: { workSharingRequestId: requestId } },
		},
		{
			name: "gets a sharing request session",
			plainPath: `/api/work-sharing-requests/${requestId}/sessions`,
			encodedPath: `/api/work-sharing-requests/${encodedRequestId}/sessions`,
			method: "GET",
			mock: "getSession" as const,
			result: { status: "ok", session: { workSharingSessionId: sessionId } },
		},
		{
			name: "starts a sharing session",
			plainPath: `/api/work-sharing-requests/${requestId}/sessions`,
			encodedPath: `/api/work-sharing-requests/${encodedRequestId}/sessions`,
			method: "POST",
			mock: "createSession" as const,
			result: {
				status: "started",
				session: { workSharingSessionId: sessionId },
			},
		},
		{
			name: "lists session messages",
			plainPath: `/api/work-sharing-sessions/${sessionId}/messages`,
			encodedPath: `/api/work-sharing-sessions/${encodedSessionId}/messages`,
			method: "GET",
			mock: "listMessages" as const,
			result: { status: "ok", messages: [{ messageText: "hello" }] },
		},
		{
			name: "creates a session message",
			plainPath: `/api/work-sharing-sessions/${sessionId}/messages`,
			encodedPath: `/api/work-sharing-sessions/${encodedSessionId}/messages`,
			method: "POST",
			mock: "createMessage" as const,
			result: { status: "created", message: { messageText: "hello" } },
		},
		{
			name: "ends a sharing session",
			plainPath: `/api/work-sharing-sessions/${sessionId}/end`,
			encodedPath: `/api/work-sharing-sessions/${encodedSessionId}/end`,
			method: "POST",
			mock: "updateSession" as const,
			result: { status: "ended", session: { workSharingSessionId: sessionId } },
		},
		{
			name: "creates a GPT live connection",
			plainPath: `/api/work-sharing-sessions/${sessionId}/gpt-live-connection`,
			encodedPath: `/api/work-sharing-sessions/${encodedSessionId}/gpt-live-connection`,
			method: "POST",
			mock: "createConnection" as const,
			result: { status: "ok", answerSdp: "answer" },
		},
	])("uses the decoded ID for $name", async (row) => {
		cases[row.mock].mockResolvedValue(row.result);
		const makeRequest = (path: string) =>
			json(path, row.method, row.method === "POST" ? undefined : undefined);
		const plain = await response(
			(await handleSharingRoute(
				makeRequest(row.plainPath),
				deps,
				async () => viewer,
			)) as Response,
		);
		cases[row.mock].mockClear();
		const encoded = await response(
			(await handleSharingRoute(
				makeRequest(row.encodedPath),
				deps,
				async () => viewer,
			)) as Response,
		);
		expect(encoded).toEqual(plain);
		expect(cases[row.mock]).toHaveBeenCalled();
		const call = cases[row.mock].mock.calls[0]?.[1] as Record<string, unknown>;
		expect(call.workSharingRequestId ?? call.workSharingSessionId).toBe(
			row.plainPath.includes("work-sharing-requests") ? requestId : sessionId,
		);
	});

	it.each([
		{
			name: "sharing request detail",
			path: "/api/work-sharing-requests/%E0%A4%A",
			method: "GET",
			mock: "get" as const,
		},
		{
			name: "sharing request session",
			path: "/api/work-sharing-requests/%zz/sessions",
			method: "GET",
			mock: "getSession" as const,
		},
		{
			name: "sharing request session creation",
			path: "/api/work-sharing-requests/%E0%A4%A/sessions",
			method: "POST",
			mock: "createSession" as const,
		},
		{
			name: "session messages",
			path: "/api/work-sharing-sessions/%zz/messages",
			method: "GET",
			mock: "listMessages" as const,
		},
		{
			name: "session message creation",
			path: "/api/work-sharing-sessions/%E0%A4%A/messages",
			method: "POST",
			mock: "createMessage" as const,
		},
		{
			name: "session ending",
			path: "/api/work-sharing-sessions/%zz/end",
			method: "POST",
			mock: "updateSession" as const,
		},
		{
			name: "GPT live connection",
			path: "/api/work-sharing-sessions/%E0%A4%A/gpt-live-connection",
			method: "POST",
			mock: "createConnection" as const,
		},
	])("rejects malformed percent encoding for $name", async (row) => {
		cases[row.mock].mockClear();
		const result = await response(
			(await handleSharingRoute(
				json(row.path, row.method),
				deps,
				async () => viewer,
			)) as Response,
		);
		expect(result).toEqual({ status: 400, body: { error: "badRequest" } });
		expect(cases[row.mock]).not.toHaveBeenCalled();
	});
});

describe("POST work-sharing message limits", () => {
	const messagePath = "/api/work-sharing-sessions/session-1/messages";
	const limiter = (allowed: boolean) => ({
		isWithinLimit: vi.fn(async (_key: string) => allowed),
	});
	it("returns 503 and records the error before saving when the limiter cannot run", async () => {
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const sharingMessageRateLimiter = {
			isWithinLimit: vi.fn(async (_key: string): Promise<boolean> => {
				throw new Error(
					"rate limit binding SHARING_MESSAGE_RATE_LIMIT is not configured",
				);
			}),
		};
		const result = await response(
			(await handleSharingRoute(
				json(messagePath, "POST", { messageText: "hello" }),
				{
					...(deps as Record<string, unknown>),
					sharingMessageRateLimiter,
				} as never,
				async () => viewer,
			)) as Response,
		);
		expect(result).toEqual({
			status: 503,
			body: { error: "rateLimitUnavailable" },
		});
		expect(cases.createMessage).not.toHaveBeenCalled();
		expect(cases.aiReply).not.toHaveBeenCalled();
		expect(consoleError).toHaveBeenCalledTimes(1);
		consoleError.mockRestore();
	});

	beforeEach(() => {
		vi.clearAllMocks();
		cases.createMessage.mockResolvedValue({
			status: "created",
			message: { speaker: "user", messageText: "hello" },
		});
		cases.aiReply.mockResolvedValue({ status: "notChatSession" });
	});

	it.each([
		{ name: "accepts 2000 characters", text: "a".repeat(2000), status: 201 },
		{
			name: "counts each emoji as one character and accepts 2000 of them",
			text: "😀".repeat(2000),
			status: 201,
		},
		{
			name: "rejects 2001 characters before saving or asking the AI",
			text: "a".repeat(2001),
			status: 413,
			error: "messageTooLong",
		},
		{
			name: "rejects 2001 emoji characters before saving or asking the AI",
			text: "😀".repeat(2001),
			status: 413,
			error: "messageTooLong",
		},
	])("$name", async ({ text, status, error }) => {
		const sharingMessageRateLimiter = limiter(true);
		const result = await response(
			(await handleSharingRoute(
				json(messagePath, "POST", { messageText: text }),
				{
					...(deps as Record<string, unknown>),
					sharingMessageRateLimiter,
				} as never,
				async () => viewer,
			)) as Response,
		);
		expect(result.status).toBe(status);
		if (status === 201) {
			expect(cases.createMessage).toHaveBeenCalledTimes(1);
			expect(cases.aiReply).toHaveBeenCalledTimes(1);
		} else {
			expect(result.body).toEqual({ error });
			expect(sharingMessageRateLimiter.isWithinLimit).not.toHaveBeenCalled();
			expect(cases.createMessage).not.toHaveBeenCalled();
			expect(cases.aiReply).not.toHaveBeenCalled();
		}
	});

	it("rejects a message over the user's per-minute limit before saving or asking the AI", async () => {
		const sharingMessageRateLimiter = limiter(false);
		const result = await response(
			(await handleSharingRoute(
				json(messagePath, "POST", { messageText: "hello" }),
				{
					...(deps as Record<string, unknown>),
					sharingMessageRateLimiter,
				} as never,
				async () => viewer,
			)) as Response,
		);
		expect(result).toEqual({ status: 429, body: { error: "rateLimited" } });
		expect(sharingMessageRateLimiter.isWithinLimit).toHaveBeenCalledWith(
			`user:${viewer.userId}`,
		);
		expect(cases.createMessage).not.toHaveBeenCalled();
		expect(cases.aiReply).not.toHaveBeenCalled();
	});

	it("accepts 2000 characters written as JSON surrogate escapes, the largest encoding of a message", async () => {
		const sharingMessageRateLimiter = limiter(true);
		const escapedText = "\\uD83D\\uDE00".repeat(2000);
		const request = new Request(`https://example.test${messagePath}`, {
			method: "POST",
			body: `{"messageText":"${escapedText}"}`,
			headers: { "content-type": "application/json" },
		});
		const result = await response(
			(await handleSharingRoute(
				request,
				{
					...(deps as Record<string, unknown>),
					sharingMessageRateLimiter,
				} as never,
				async () => viewer,
			)) as Response,
		);
		expect(result.status).toBe(201);
		expect(cases.createMessage).toHaveBeenCalledTimes(1);
	});

	it("stops reading a streamed body that passes the size limit, before parsing it", async () => {
		const halfDuplex = { duplex: "half" } as const;
		const chunk = new TextEncoder().encode("a".repeat(65536));
		let bytesPulled = 0;
		const body = new ReadableStream<Uint8Array>({
			pull(controller) {
				if (bytesPulled >= 10 * 1024 * 1024) {
					controller.close();
					return;
				}
				bytesPulled += chunk.byteLength;
				controller.enqueue(chunk);
			},
		});
		const request = new Request(`https://example.test${messagePath}`, {
			method: "POST",
			body,
			headers: { "content-type": "application/json" },
			...halfDuplex,
		});
		const sharingMessageRateLimiter = limiter(true);
		const result = await response(
			(await handleSharingRoute(
				request,
				{
					...(deps as Record<string, unknown>),
					sharingMessageRateLimiter,
				} as never,
				async () => viewer,
			)) as Response,
		);
		expect(result).toEqual({ status: 413, body: { error: "messageTooLong" } });
		expect(bytesPulled).toBeLessThan(1024 * 1024);
		expect(cases.createMessage).not.toHaveBeenCalled();
		expect(cases.aiReply).not.toHaveBeenCalled();
	});
});
