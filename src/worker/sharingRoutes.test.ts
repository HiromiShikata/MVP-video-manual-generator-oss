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
