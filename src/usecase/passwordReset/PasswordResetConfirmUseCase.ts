import type { PasswordResetRepository } from "../../domain/passwordReset/PasswordResetRepository";
export const PASSWORD_MIN_LENGTH = 8;
export type PasswordResetConfirmResult =
	| { kind: "reset" }
	| { kind: "invalid-or-expired" }
	| { kind: "weak-password" };
export const confirmPasswordReset = async (
	deps: {
		passwordResetRepository: PasswordResetRepository;
		hashToken: (rawToken: string) => Promise<string>;
		hashPassword: (password: string) => Promise<string>;
		now: () => Date;
	},
	input: { token: string; newPassword: string },
): Promise<PasswordResetConfirmResult> => {
	if (input.newPassword.length < PASSWORD_MIN_LENGTH)
		return { kind: "weak-password" };
	const result = await deps.passwordResetRepository.completeReset({
		tokenHash: await deps.hashToken(input.token),
		passwordHash: await deps.hashPassword(input.newPassword),
		now: deps.now(),
	});
	return result === "reset"
		? { kind: "reset" }
		: { kind: "invalid-or-expired" };
};
