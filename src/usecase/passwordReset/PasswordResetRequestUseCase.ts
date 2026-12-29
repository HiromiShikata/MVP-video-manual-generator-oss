import type { MailSender } from "../../domain/mail/MailSender";
import type { PasswordResetRepository } from "../../domain/passwordReset/PasswordResetRepository";
import { buildPasswordResetMail } from "../../domain/passwordReset/passwordResetMail";
export const PASSWORD_RESET_REQUEST_LIMIT_PER_HOUR = 3;
export const PASSWORD_RESET_TOKEN_LIFETIME_MINUTES = 30;
export type PasswordResetRequestDependencies = {
	findCredentialByLoginEmail: (
		loginEmail: string,
	) => Promise<{ user: { userId: string }; passwordHash: string } | null>;
	passwordResetRepository: PasswordResetRepository;
	mailSender: MailSender;
	reportOperatorError: (input: {
		kind: "password-reset-mail";
		occurredAt: Date;
	}) => Promise<void>;
	now: () => Date;
	runInBackground: (task: Promise<void>) => void;
	createToken: () => string;
	hashToken: (rawToken: string) => Promise<string>;
	hashEmail: (loginEmail: string) => Promise<string>;
	resetBaseUrl: string;
};
const processPasswordResetRequest = async (
	deps: PasswordResetRequestDependencies,
	input: { loginEmail: string },
): Promise<void> => {
	const requestedAt = deps.now();
	const emailHash = await deps.hashEmail(input.loginEmail);
	await deps.passwordResetRepository.recordRequest({ emailHash, requestedAt });
	const since = new Date(requestedAt.getTime() - 60 * 60 * 1000);
	if (
		(await deps.passwordResetRepository.countRequestsSince({
			emailHash,
			since,
		})) > PASSWORD_RESET_REQUEST_LIMIT_PER_HOUR
	)
		return;
	const credential = await deps.findCredentialByLoginEmail(input.loginEmail);
	if (credential === null) return;
	const rawToken = deps.createToken();
	await deps.passwordResetRepository.saveToken({
		tokenHash: await deps.hashToken(rawToken),
		userId: credential.user.userId,
		expiresAt: new Date(
			deps.now().getTime() + PASSWORD_RESET_TOKEN_LIFETIME_MINUTES * 60 * 1000,
		),
		usedAt: null,
	});
	const mail = buildPasswordResetMail({
		to: input.loginEmail,
		resetUrl: `${deps.resetBaseUrl}/password-reset/confirm?token=${rawToken}`,
	});
	const result = await deps.mailSender.sendMail(mail);
	if (result.kind === "sent") return;
	const reason = result.kind === "failed" ? result.reason : result.kind;
	console.error(`password-reset-mail ${reason}`);
	await deps.reportOperatorError({
		kind: "password-reset-mail",
		occurredAt: deps.now(),
	});
};

/*
 * Every request does the same work before it returns: all lookups, token
 * creation and sending run in the background, so the response time does not
 * reveal whether the email is registered.
 */
export const requestPasswordReset = async (
	deps: PasswordResetRequestDependencies,
	input: { loginEmail: string },
): Promise<void> => {
	deps.runInBackground(
		processPasswordResetRequest(deps, input).catch((error: unknown) => {
			console.error(
				`password-reset-request ${error instanceof Error ? error.name : "Error"}`,
			);
		}),
	);
};
