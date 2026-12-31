import { afterEach, describe, expect, it, vi } from "vitest";
import { sessionExpiredEventName } from "../../../app/apiFetch";
import { getSkillJson, SkillApiError } from "./skillApiClient";

describe("skill API client", () => {
	afterEach(() => vi.restoreAllMocks());

	it("announces an expired session through apiFetch", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ error: "expired" }), { status: 401 }),
		);
		const expired = vi.fn();
		window.addEventListener(sessionExpiredEventName, expired);

		try {
			await expect(getSkillJson("/api/skills")).rejects.toBeInstanceOf(
				SkillApiError,
			);
			expect(expired).toHaveBeenCalledTimes(1);
		} finally {
			window.removeEventListener(sessionExpiredEventName, expired);
		}
	});
});
