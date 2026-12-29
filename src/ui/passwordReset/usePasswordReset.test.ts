import { describe, expect, it, vi } from "vitest";
import { usePasswordReset } from "./usePasswordReset";

describe("usePasswordReset", () => {
	it.each([
		{ status: 202, result: { kind: "accepted" } },
		{ status: 400, result: { kind: "error" } },
	])("maps request status $status", async ({ status, result }) => {
		const fetchMock = vi.fn(async (_input: RequestInfo, init?: RequestInit) => {
			expect(JSON.parse(String(init?.body))).toEqual({
				loginEmail: "user@example.com",
			});
			return new Response(JSON.stringify({}), { status });
		});
		const hook = usePasswordReset({ fetch: fetchMock } as never);
		expect(await hook.requestPasswordReset("user@example.com")).toEqual(result);
	});
});
