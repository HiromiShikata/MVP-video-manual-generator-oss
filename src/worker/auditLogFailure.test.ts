import { describe, expect, it, vi } from "vitest";
import worker from "./index";

const applicationRequest = vi.hoisted(() => vi.fn());
vi.mock("../application/handleRequest", () => ({
	handleRequest: applicationRequest,
}));

describe("audit-log recording failures", () => {
	it("keeps the user's response when viewer lookup fails", async () => {
		const error = new Error("viewer lookup failed");
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		applicationRequest.mockResolvedValue(
			Response.json({ unchanged: true }, { status: 418 }),
		);
		const response = await worker.fetch(
			new Request("https://example.test/api/users", { method: "POST" }),
			{
				DB: {} as never,
				FEATURE_FLAGS: "audit-log",
				viewerResolver: vi.fn().mockRejectedValue(error),
				userDirectory: {} as never,
			} as never,
		);

		expect(response.status).toBe(418);
		await expect(response.json()).resolves.toEqual({ unchanged: true });
		expect(consoleError).toHaveBeenCalledWith(error);
		consoleError.mockRestore();
	});
});
