import { describe, expect, it, vi } from "vitest";
import type { OperatorErrorDigestRepository } from "../../domain/operatorNotification/OperatorErrorDigestRepository";
import { sendOperatorErrorDigests } from "./OperatorErrorDigestSendUseCase";

const digest = {
	kind: "password-reset-mail" as const,
	utcDay: "2026-12-27",
	occurrenceCount: 2,
	firstOccurredAt: new Date("2026-12-27T00:00:00Z"),
	lastOccurredAt: new Date("2026-12-27T01:00:00Z"),
};

describe("sendOperatorErrorDigests", () => {
	it("sends old digests, marks success, and keeps failures unsent", async () => {
		const markSent = vi.fn(async () => undefined);
		const logError = vi.fn();
		const result = await sendOperatorErrorDigests({
			digestRepository: {
				recordOccurrence: vi.fn(async () => undefined),
				listUnsentBefore: async () => [
					digest,
					{ ...digest, utcDay: "2026-12-26" },
				],
				markSent,
			},
			mailSender: {
				sendMail: vi
					.fn()
					.mockResolvedValueOnce({ kind: "sent" })
					.mockResolvedValueOnce({ kind: "failed", reason: "rejected" }),
			},
			operatorAddress: "operator@example.com",
			today: new Date("2026-12-28T00:00:00Z"),
			logError,
		});
		expect(result).toEqual({ sent: 1, failed: 1 });
		expect(markSent).toHaveBeenCalledOnce();
		expect(logError).toHaveBeenCalledWith("rejected");
	});

	it("sends nothing without an operator address", async () => {
		const sendMail = vi.fn();
		expect(
			await sendOperatorErrorDigests({
				digestRepository: {
					recordOccurrence: vi.fn(async () => undefined),
					listUnsentBefore: vi.fn(async () => []),
					markSent: vi.fn(async () => undefined),
				} satisfies OperatorErrorDigestRepository,
				mailSender: { sendMail },
				operatorAddress: undefined,
				today: new Date(),
				logError: vi.fn(),
			}),
		).toEqual({ sent: 0, failed: 0 });
		expect(sendMail).not.toHaveBeenCalled();
	});
});
