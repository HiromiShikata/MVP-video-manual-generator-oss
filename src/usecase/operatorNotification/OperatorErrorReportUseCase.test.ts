import { describe, expect, it, vi } from "vitest";
import { reportOperatorError } from "./OperatorErrorReportUseCase";

describe("reportOperatorError", () => {
	it.each([
		{ enabled: false, calls: 0 },
		{ enabled: true, calls: 1 },
	])("records only when enabled", async ({ enabled, calls }) => {
		const recordOccurrence = vi.fn(async () => undefined);
		await reportOperatorError(
			{
				digestRepository: { recordOccurrence },
				errorNotificationEnabled: enabled,
				logError: vi.fn(),
			} as never,
			{
				kind: "password-reset-mail",
				occurredAt: new Date("2026-12-28T00:00:00Z"),
			},
		);
		expect(recordOccurrence).toHaveBeenCalledTimes(calls);
	});

	it("swallows repository failures and logs kind and error name only", async () => {
		const logError = vi.fn();
		await reportOperatorError(
			{
				digestRepository: {
					recordOccurrence: async () => {
						throw new TypeError("sensitive message");
					},
				},
				errorNotificationEnabled: true,
				logError,
			} as never,
			{ kind: "password-reset-mail", occurredAt: new Date() },
		);
		expect(logError).toHaveBeenCalledOnce();
		expect(logError.mock.calls[0][0]).toContain("password-reset-mail");
		expect(logError.mock.calls[0][0]).toContain("TypeError");
		expect(logError.mock.calls[0][0]).not.toContain("sensitive message");
	});
});
