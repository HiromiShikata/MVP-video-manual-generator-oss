import { describe, expect, it, vi } from "vitest";
import {
	handlePasswordResetConfirmRoute,
	handlePasswordResetRequestRoute,
} from "./passwordResetRoutes";
import type { PasswordResetRouteDependencies } from "./passwordResetRoutes";

const request = (body: unknown) =>
	new Request("https://host/api/password-reset-requests", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: typeof body === "string" ? body : JSON.stringify(body),
	});
const deps = (
	enabled: boolean,
): PasswordResetRouteDependencies & {
	requestPasswordReset: ReturnType<typeof vi.fn>;
	confirmPasswordReset: ReturnType<typeof vi.fn>;
} => {
	const requestPasswordReset = vi.fn<
		PasswordResetRouteDependencies["requestPasswordReset"]
	>(async () => undefined);
	const confirmPasswordReset = vi.fn<
		PasswordResetRouteDependencies["confirmPasswordReset"]
	>(async () => ({ kind: "reset" as const }));
	return {
		passwordResetEnabled: enabled,
		requestPasswordReset,
		confirmPasswordReset,
	};
};

describe("password reset routes", () => {
	it("gates disabled routes and rejects malformed request bodies", async () => {
		const disabled = deps(false);
		expect(
			(
				await handlePasswordResetRequestRoute(
					request({ loginEmail: "a@example.com" }),
					disabled,
				)
			).status,
		).toBe(404);
		expect(disabled.requestPasswordReset).not.toHaveBeenCalled();
		const enabled = deps(true);
		for (const body of ["not-json", {}, { loginEmail: 1 }])
			expect(
				(await handlePasswordResetRequestRoute(request(body), enabled)).status,
			).toBe(400);
	});

	it("returns identical accepted responses for all valid emails", async () => {
		const enabled = deps(true);
		const first = await handlePasswordResetRequestRoute(
			request({ loginEmail: "known@example.com" }),
			enabled,
		);
		const second = await handlePasswordResetRequestRoute(
			request({ loginEmail: "unknown@example.com" }),
			enabled,
		);
		expect(first.status).toBe(202);
		expect(await first.text()).toBe(await second.text());
		expect(first.headers.get("content-type")).toContain("application/json");
	});

	it.each([
		{ kind: "reset", status: 200, body: { status: "reset" } },
		{
			kind: "invalid-or-expired",
			status: 400,
			body: { error: "invalid-or-expired" },
		},
		{ kind: "weak-password", status: 400, body: { error: "weak-password" } },
	] as const)("maps confirm result $kind", async ({ kind, status, body }) => {
		const enabled = deps(true);
		enabled.confirmPasswordReset.mockResolvedValue({ kind });
		const response = await handlePasswordResetConfirmRoute(
			new Request("https://host/api/password-resets", {
				method: "POST",
				body: JSON.stringify({ token: "token", newPassword: "password" }),
				headers: { "content-type": "application/json" },
			}),
			enabled,
		);
		expect(response.status).toBe(status);
		expect(await response.json()).toEqual(body);
		expect(response.headers.get("content-type")).toContain("application/json");
	});
});
