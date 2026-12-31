import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWorkSharingSession } from "./useWorkSharingSession";

const response = (messages: unknown[]) =>
	new Response(JSON.stringify(messages), {
		status: 200,
		headers: { "content-type": "application/json" },
	});

describe("useWorkSharingSession", () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("keeps polling after a user message until its AI reply arrives", async () => {
		vi.useFakeTimers();
		let messageFetchCount = 0;
		vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
			if (init?.method === "POST") return response([]);
			messageFetchCount += 1;
			return response(
				messageFetchCount < 3
					? [
							{
								sharingMessageId: "ai-start",
								speaker: "ai",
								messageText: "開始しました",
								spokenAt: "2026-12-24T23:59:00Z",
							},
							{
								sharingMessageId: "user-message",
								speaker: "user",
								messageText: "確認します",
								spokenAt: "2026-12-25T00:00:00Z",
							},
						]
					: [
							{
								sharingMessageId: "ai-start",
								speaker: "ai",
								messageText: "開始しました",
								spokenAt: "2026-12-24T23:59:00Z",
							},
							{
								sharingMessageId: "user-message",
								speaker: "user",
								messageText: "確認します",
								spokenAt: "2026-12-25T00:00:00Z",
							},
							{
								sharingMessageId: "ai-message",
								speaker: "ai",
								messageText: "確認しました",
								spokenAt: "2026-12-25T00:00:01Z",
							},
						],
			);
		});
		const { result } = renderHook(() =>
			useWorkSharingSession("session-1", "chat"),
		);
		await act(async () => {
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(messageFetchCount).toBe(1);
		await act(async () => {
			await result.current.sendMessage("確認します");
		});
		await act(async () => {
			await vi.advanceTimersByTimeAsync(2_000);
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(messageFetchCount).toBe(3);
		expect(result.current.aiReplyPending).toBe(false);
		const fetchCountAfterReply = messageFetchCount;
		await act(async () => {
			await vi.advanceTimersByTimeAsync(4_000);
		});
		expect(messageFetchCount).toBe(fetchCountAfterReply);
	});

	const userMessageOnly = () =>
		response([
			{
				sharingMessageId: "user-message",
				speaker: "user",
				messageText: "確認します",
				spokenAt: "2026-12-25T00:00:00Z",
			},
		]);

	it("keeps the reply pending while the reply window has not ended", async () => {
		vi.useFakeTimers();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) =>
			init?.method === "POST" ? response([]) : userMessageOnly(),
		);
		const { result } = renderHook(() =>
			useWorkSharingSession("session-1", "chat"),
		);
		await act(async () => {
			await result.current.sendMessage("確認します");
		});
		await act(async () => {
			await vi.advanceTimersByTimeAsync(60_000);
		});
		expect(result.current.aiReplyPending).toBe(true);
	});

	it("clears the pending reply once 120 seconds pass without an AI reply", async () => {
		vi.useFakeTimers();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) =>
			init?.method === "POST" ? response([]) : userMessageOnly(),
		);
		const { result } = renderHook(() =>
			useWorkSharingSession("session-1", "chat"),
		);
		await act(async () => {
			await result.current.sendMessage("確認します");
		});
		await act(async () => {
			await vi.advanceTimersByTimeAsync(122_000);
		});
		expect(result.current.aiReplyPending).toBe(false);
	});

	it("tells the user and keeps the typed text when no AI reply arrives in time", async () => {
		vi.useFakeTimers();
		vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) =>
			init?.method === "POST" ? response([]) : userMessageOnly(),
		);
		const { result } = renderHook(() =>
			useWorkSharingSession("session-1", "chat"),
		);
		await act(async () => {
			await result.current.sendMessage("確認します");
		});
		await act(async () => {
			await vi.advanceTimersByTimeAsync(122_000);
		});
		expect(result.current.aiReplyPending).toBe(false);
		expect(result.current.errorMessage).toBe(
			"返信を作れませんでした。もう一度送ってください。",
		);
		expect(result.current.chatDraft).toBe("確認します");
	});

	it("explains a lost connection in Japanese instead of the English exception text", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(
			new TypeError("Failed to fetch"),
		);
		const { result } = renderHook(() =>
			useWorkSharingSession("session-1", "chat"),
		);
		await waitFor(() =>
			expect(result.current.errorMessage).toBe(
				"通信に失敗しました。通信環境を確かめて、もう一度操作してください。",
			),
		);
	});

	const sessionMessage = (
		sharingMessageId: string,
		speaker: "user" | "ai",
		messageText: string,
		spokenAt = "2026-12-25T00:00:00Z",
	) => ({
		sharingMessageId,
		speaker,
		messageText,
		spokenAt,
	});

	it("polls a session whose newest message is from the user and exposes the AI reply written later", async () => {
		vi.useFakeTimers();
		let aiReplyWritten = false;
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async () =>
				response(
					aiReplyWritten
						? [
								sessionMessage(
									"ai-start",
									"ai",
									"開始しました",
									"2026-12-24T23:59:00Z",
								),
								sessionMessage("user-message", "user", "確認します"),
								sessionMessage(
									"ai-message",
									"ai",
									"確認しました",
									"2026-12-25T00:00:01Z",
								),
							]
						: [
								sessionMessage(
									"ai-start",
									"ai",
									"開始しました",
									"2026-12-24T23:59:00Z",
								),
								sessionMessage("user-message", "user", "確認します"),
							],
				),
			);
		const { result } = renderHook(() =>
			useWorkSharingSession("session-1", "chat"),
		);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(0);
		});
		expect(result.current.messages.map((message) => message.speaker)).toEqual([
			"ai",
			"user",
		]);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(4_000);
		});
		aiReplyWritten = true;
		await act(async () => {
			await vi.advanceTimersByTimeAsync(10_000);
		});
		expect(result.current.messages.map((message) => message.speaker)).toEqual([
			"ai",
			"user",
			"ai",
		]);
		expect(result.current.messages[2]?.messageText).toBe("確認しました");
		const fetchCountAfterReply = fetchMock.mock.calls.length;
		await act(async () => {
			await vi.advanceTimersByTimeAsync(10_000);
		});
		expect(fetchMock.mock.calls.length).toBe(fetchCountAfterReply);
	});

	it("stops polling a session with no AI reply once the reply window ends", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async () =>
				response([sessionMessage("user-message", "user", "確認します")]),
			);
		renderHook(() => useWorkSharingSession("session-1", "chat"));
		await act(async () => {
			await vi.advanceTimersByTimeAsync(130_000);
		});
		const fetchCountAtWindowEnd = fetchMock.mock.calls.length;
		expect(fetchCountAtWindowEnd).toBeGreaterThan(1);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(20_000);
		});
		expect(fetchMock.mock.calls.length).toBe(fetchCountAtWindowEnd);
	});

	it("keeps polling while an expected AI reply is missing even when the newest message is AI, and exposes the reply written later", async () => {
		vi.useFakeTimers();
		let replyWritten = false;
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(async () =>
				response(
					replyWritten
						? [
								sessionMessage(
									"user-message",
									"user",
									"確認します",
									"2026-12-25T00:00:00Z",
								),
								sessionMessage(
									"ai-start",
									"ai",
									"開始しました",
									"2026-12-25T00:00:01Z",
								),
								sessionMessage(
									"ai-reply",
									"ai",
									"確認しました",
									"2026-12-25T00:00:02Z",
								),
							]
						: [
								sessionMessage(
									"user-message",
									"user",
									"確認します",
									"2026-12-25T00:00:00Z",
								),
								sessionMessage(
									"ai-start",
									"ai",
									"開始しました",
									"2026-12-25T00:00:01Z",
								),
							],
				),
			);
		const { result } = renderHook(() =>
			useWorkSharingSession("session-1", "chat"),
		);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(0);
		});
		const fetchCountAtFirstLoad = fetchMock.mock.calls.length;
		await act(async () => {
			await vi.advanceTimersByTimeAsync(4_000);
		});
		expect(fetchMock.mock.calls.length).toBeGreaterThan(fetchCountAtFirstLoad);
		replyWritten = true;
		await act(async () => {
			await vi.advanceTimersByTimeAsync(10_000);
		});
		expect(result.current.messages.map((message) => message.speaker)).toEqual([
			"user",
			"ai",
			"ai",
		]);
		expect(result.current.messages[2]?.messageText).toBe("確認しました");
	});

	it("keeps polling a session whose AI reply is still missing until the reply window ends", async () => {
		const cases = [
			{
				name: "the session start AI message and one user message, no reply yet",
				messages: [
					sessionMessage("ai-start", "ai", "開始しました"),
					sessionMessage("user-message", "user", "確認します"),
				],
			},
			{
				name: "one reply written, the second user message still unanswered",
				messages: [
					sessionMessage("ai-start", "ai", "開始しました"),
					sessionMessage("user-first", "user", "最初の質問"),
					sessionMessage("ai-first", "ai", "最初の回答"),
					sessionMessage("user-second", "user", "次の質問"),
				],
			},
		];
		for (const testCase of cases) {
			vi.useFakeTimers();
			const fetchMock = vi
				.spyOn(globalThis, "fetch")
				.mockImplementation(async () => response(testCase.messages));
			const { unmount } = renderHook(() =>
				useWorkSharingSession("session-1", "chat"),
			);
			await act(async () => {
				await vi.advanceTimersByTimeAsync(130_000);
			});
			const fetchCountAtWindowEnd = fetchMock.mock.calls.length;
			expect(fetchCountAtWindowEnd, testCase.name).toBeGreaterThan(1);
			await act(async () => {
				await vi.advanceTimersByTimeAsync(20_000);
			});
			expect(fetchMock.mock.calls.length, testCase.name).toBe(
				fetchCountAtWindowEnd,
			);
			unmount();
			vi.restoreAllMocks();
		}
	});

	it("counts the reply target from the messages at send time, so a reply already shown cannot satisfy the wait", async () => {
		vi.useFakeTimers();
		let serverMessages = [
			sessionMessage("user-first", "user", "最初の質問"),
			sessionMessage("ai-first", "ai", "最初の回答"),
		];
		vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
			if (init?.method === "POST") {
				serverMessages = [
					...serverMessages,
					sessionMessage("user-second", "user", "次の質問"),
				];
				return response([]);
			}
			return response(serverMessages);
		});
		const { result } = renderHook(() =>
			useWorkSharingSession("session-1", "chat"),
		);
		const sendMessageBeforeLoad = result.current.sendMessage;
		await act(async () => {
			await vi.advanceTimersByTimeAsync(0);
		});
		expect(
			result.current.messages.filter((message) => message.speaker === "ai"),
		).toHaveLength(1);
		await act(async () => {
			await sendMessageBeforeLoad("次の質問");
		});
		await act(async () => {
			await vi.advanceTimersByTimeAsync(10_000);
		});
		expect(result.current.aiReplyPending).toBe(true);
		expect(
			result.current.messages.filter((message) => message.speaker === "ai"),
		).toHaveLength(1);
		serverMessages = [
			...serverMessages,
			sessionMessage("ai-second", "ai", "次の回答"),
		];
		await act(async () => {
			await vi.advanceTimersByTimeAsync(10_000);
		});
		expect(
			result.current.messages
				.filter((message) => message.speaker === "ai")
				.map((message) => message.messageText),
		).toEqual(["最初の回答", "次の回答"]);
		expect(result.current.aiReplyPending).toBe(false);
	});

	it("does not reread a voice session while its first read is still pending", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockImplementation(() => new Promise<Response>(() => undefined));
		renderHook(() => useWorkSharingSession("session-1", "voice"));
		await act(async () => {
			await vi.advanceTimersByTimeAsync(5_000);
		});
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
