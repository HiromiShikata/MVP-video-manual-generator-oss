import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useLogin } from "../login/useLogin";
import { useManualSummaries } from "../manual/useManualRepository";
import { sessionExpiredEventName } from "./apiFetch";

const watchSessionExpiry = () => {
	const expired = vi.fn();
	window.addEventListener(sessionExpiredEventName, expired);
	return {
		expired,
		stop: () => window.removeEventListener(sessionExpiredEventName, expired),
	};
};

describe("session expiry on screens", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("does not announce an expired session for a wrong password on sign-in", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ error: "unauthenticated" }), {
				status: 401,
			}),
		);
		const watch = watchSessionExpiry();
		try {
			const { result } = renderHook(() => useLogin(() => undefined));
			await act(async () => {
				await result.current.login("owner@example.com", "wrong-password");
			});
			expect(result.current.invalid).toBe(true);
			expect(watch.expired).not.toHaveBeenCalled();
		} finally {
			watch.stop();
		}
	});

	it("explains a lost connection on the manual list in Japanese", async () => {
		vi.spyOn(globalThis, "fetch").mockRejectedValue(
			new TypeError("Failed to fetch"),
		);
		const { result } = renderHook(() => useManualSummaries());
		await waitFor(() =>
			expect(result.current.errorMessage).toBe(
				"通信に失敗しました。通信環境を確かめて、もう一度操作してください。",
			),
		);
	});
});
