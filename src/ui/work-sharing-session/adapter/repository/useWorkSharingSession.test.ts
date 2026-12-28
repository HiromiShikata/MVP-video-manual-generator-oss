import { act, renderHook } from "@testing-library/react";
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
								sharingMessageId: "user-message",
								speaker: "user",
								messageText: "確認します",
								spokenAt: "2026-12-25T00:00:00Z",
							},
						]
					: [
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
});
