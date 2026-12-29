import { describe, expect, it, vi } from "vitest";
import type { PasswordResetRepository } from "../../domain/passwordReset/PasswordResetRepository";
import { confirmPasswordReset } from "./PasswordResetConfirmUseCase";

describe("confirmPasswordReset", () => {
	it.each([
		{ password: "short", result: { kind: "weak-password" }, complete: false },
		{
			password: "long-enough",
			result: { kind: "invalid-or-expired" },
			complete: true,
		},
	])("maps $result.kind", async ({ password, result, complete }) => {
		const completeReset = vi.fn(async () => "invalid-or-expired" as const);
		const passwordResetRepository: PasswordResetRepository = {
			recordRequest: async () => undefined,
			countRequestsSince: async () => 0,
			saveToken: async () => undefined,
			completeReset,
		};
		const actual = await confirmPasswordReset(
			{
				passwordResetRepository,
				hashToken: async () => "token-hash",
				hashPassword: async () => "password-hash",
				now: () => new Date("2026-12-28T00:00:00Z"),
			},
			{ token: "token", newPassword: password },
		);
		expect(actual).toEqual(result);
		expect(completeReset).toHaveBeenCalledTimes(complete ? 1 : 0);
	});

	it("hashes both values and returns reset", async () => {
		const completeReset = vi.fn(async (input: unknown) => {
			expect(input).toEqual({
				tokenHash: "token-hash",
				passwordHash: "password-hash",
				now: new Date("2026-12-28T00:00:00Z"),
			});
			return "reset" as const;
		});
		const passwordResetRepository: PasswordResetRepository = {
			recordRequest: async () => undefined,
			countRequestsSince: async () => 0,
			saveToken: async () => undefined,
			completeReset,
		};
		expect(
			await confirmPasswordReset(
				{
					passwordResetRepository,
					hashToken: async () => "token-hash",
					hashPassword: async () => "password-hash",
					now: () => new Date("2026-12-28T00:00:00Z"),
				},
				{ token: "raw-token", newPassword: "long-enough" },
			),
		).toEqual({ kind: "reset" });
	});
});
