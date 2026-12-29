import { describe, expect, it, vi } from "vitest";
import type { MailMessage } from "../../domain/mail/MailSender";
import type { PasswordResetTokenRecord } from "../../domain/passwordReset/PasswordResetRepository";
import type { PasswordResetRequestDependencies } from "./PasswordResetRequestUseCase";
import { requestPasswordReset } from "./PasswordResetRequestUseCase";

type State = {
	requests: Date[];
	tokens: PasswordResetTokenRecord[];
	mails: MailMessage[];
	background: Promise<void>[];
};
const emptyState = (): State => ({
	requests: [],
	tokens: [],
	mails: [],
	background: [],
});
const dependencies = (
	state: State,
	registered = true,
	sendResult: "sent" | "failed" | "not-configured" = "sent",
): PasswordResetRequestDependencies & { state: State } => {
	const now = new Date("2026-12-28T00:00:00Z");
	return {
		state,
		findCredentialByLoginEmail: vi.fn(async () =>
			registered ? { user: { userId: "user-1" }, passwordHash: "old" } : null,
		),
		passwordResetRepository: {
			recordRequest: vi.fn(async ({ requestedAt }) => {
				state.requests.push(requestedAt);
			}),
			countRequestsSince: vi.fn(
				async ({ since }: { since: Date }) =>
					state.requests.filter((date) => date >= since).length,
			),
			saveToken: vi.fn(async (token) => {
				state.tokens.push(token);
			}),
			completeReset: vi.fn(async () => "invalid-or-expired" as const),
		},
		mailSender: {
			sendMail: vi.fn(async (mail) => {
				state.mails.push(mail);
				if (sendResult === "sent") return { kind: "sent" as const };
				if (sendResult === "not-configured")
					return { kind: "not-configured" as const };
				return { kind: "failed" as const, reason: "rejected" as const };
			}),
		},
		reportOperatorError: vi.fn(async () => undefined),
		now: () => now,
		runInBackground: (task: Promise<void>) => {
			state.background.push(task);
		},
		createToken: () => "raw-token",
		hashToken: vi.fn(async () => "stored-hash-1"),
		hashEmail: vi.fn(async (email: string) => `email:${email}`),
		resetBaseUrl: "https://host",
	};
};
const finishBackground = async (state: State): Promise<void> => {
	await Promise.all(state.background);
};

describe("requestPasswordReset", () => {
	it.each([true, false])(
		"resolves without waiting for lookup, token or mail work (registered: %s)",
		async (registered) => {
			const deps = dependencies(emptyState(), registered);
			deps.hashEmail = vi.fn(() => new Promise<string>(() => undefined));
			await expect(
				requestPasswordReset(deps, { loginEmail: "user@example.com" }),
			).resolves.toBeUndefined();
			expect(deps.state.background).toHaveLength(1);
		},
	);

	it("does the same work for registered and unregistered requests, and only registered ones send", async () => {
		const registered = dependencies(emptyState());
		const unregistered = dependencies(emptyState(), false);
		await requestPasswordReset(registered, { loginEmail: "user@example.com" });
		await requestPasswordReset(unregistered, {
			loginEmail: "user@example.com",
		});
		await finishBackground(registered.state);
		await finishBackground(unregistered.state);
		expect(
			registered.passwordResetRepository.recordRequest,
		).toHaveBeenCalledTimes(1);
		expect(
			unregistered.passwordResetRepository.recordRequest,
		).toHaveBeenCalledTimes(1);
		expect(
			registered.passwordResetRepository.countRequestsSince,
		).toHaveBeenCalledTimes(1);
		expect(
			unregistered.passwordResetRepository.countRequestsSince,
		).toHaveBeenCalledTimes(1);
		expect(registered.state.tokens[0]).toMatchObject({
			tokenHash: "stored-hash-1",
			userId: "user-1",
			usedAt: null,
		});
		expect(JSON.stringify(registered.state.tokens[0])).not.toContain(
			"raw-token",
		);
		expect(registered.state.mails[0]?.textBody).toContain(
			"https://host/password-reset/confirm?token=raw-token",
		);
		expect(unregistered.state.tokens).toHaveLength(0);
		expect(unregistered.state.mails).toHaveLength(0);
	});

	it("refuses the fourth request, but sends the third", async () => {
		const deps = dependencies(emptyState());
		for (let i = 0; i < 4; i++)
			await requestPasswordReset(deps, { loginEmail: "user@example.com" });
		await finishBackground(deps.state);
		expect(deps.state.mails).toHaveLength(3);
		expect(deps.state.tokens).toHaveLength(3);
	});

	it("reports a failed background send without exposing credentials", async () => {
		const deps = dependencies(emptyState(), true, "failed");
		const error = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		await requestPasswordReset(deps, { loginEmail: "secret@example.com" });
		await finishBackground(deps.state);
		expect(deps.reportOperatorError).toHaveBeenCalledOnce();
		expect(deps.reportOperatorError).toHaveBeenCalledWith(
			expect.objectContaining({ kind: "password-reset-mail" }),
		);
		expect(error.mock.calls.flat().join(" ")).not.toContain(
			"secret@example.com",
		);
		expect(error.mock.calls.flat().join(" ")).not.toContain("raw-token");
		error.mockRestore();
	});

	it.each([
		{ sendResult: "not-configured" as const, logged: "not-configured" },
		{ sendResult: "failed" as const, logged: "rejected" },
	])(
		"logs the send outcome $logged and reports it to the operator",
		async ({ sendResult, logged }) => {
			const deps = dependencies(emptyState(), true, sendResult);
			const error = vi
				.spyOn(console, "error")
				.mockImplementation(() => undefined);
			await requestPasswordReset(deps, { loginEmail: "user@example.com" });
			await finishBackground(deps.state);
			expect(error).toHaveBeenCalledWith(`password-reset-mail ${logged}`);
			expect(deps.reportOperatorError).toHaveBeenCalledWith({
				kind: "password-reset-mail",
				occurredAt: new Date("2026-12-28T00:00:00Z"),
			});
			error.mockRestore();
		},
	);

	it("logs and keeps a failing lookup out of the response", async () => {
		const deps = dependencies(emptyState());
		deps.findCredentialByLoginEmail = vi.fn(async () => {
			throw new TypeError("db down");
		});
		const error = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		await expect(
			requestPasswordReset(deps, { loginEmail: "user@example.com" }),
		).resolves.toBeUndefined();
		await finishBackground(deps.state);
		expect(error).toHaveBeenCalledWith("password-reset-request TypeError");
		error.mockRestore();
	});
});
