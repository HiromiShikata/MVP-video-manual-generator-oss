import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, sessionExpiredEventName } from "./apiFetch";

describe("apiFetch", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each([
		{ path: "/api/sessions", status: 401, announced: false },
		{ path: "/api/recordings", status: 200, announced: false },
		{ path: "/api/recordings", status: 401, announced: true },
		{ path: "/api/work-sharing-requests", status: 401, announced: true },
	])(
		"announces an expired session for $path with status $status: $announced",
		async ({ path, status, announced }) => {
			vi.spyOn(globalThis, "fetch").mockResolvedValue(
				new Response(null, { status }),
			);
			const expired = vi.fn();
			window.addEventListener(sessionExpiredEventName, expired);
			try {
				const response = await apiFetch(path);
				expect(response.status).toBe(status);
				expect(expired).toHaveBeenCalledTimes(announced ? 1 : 0);
			} finally {
				window.removeEventListener(sessionExpiredEventName, expired);
			}
		},
	);
});
