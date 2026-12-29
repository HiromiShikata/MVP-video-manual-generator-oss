import { beforeEach, describe, expect, it, vi } from "vitest";
import worker from "./index";

const runDailyWorkAnalysis = vi.hoisted(() => vi.fn());
const sendOperatorErrorDigests = vi.hoisted(() => vi.fn());
vi.mock("./dailyWorkAnalysis", () => ({ runDailyWorkAnalysis }));
vi.mock(
	"../usecase/operatorNotification/OperatorErrorDigestSendUseCase",
	() => ({
		sendOperatorErrorDigests,
	}),
);

type ScheduledWorker = {
	scheduled(
		controller: { scheduledTime: number },
		environment: Record<string, unknown>,
	): Promise<void>;
};

const scheduled = (worker as unknown as ScheduledWorker).scheduled;
const scheduledTime = Date.parse("2026-12-28T20:00:00Z");

describe("scheduled operator error digest", () => {
	beforeEach(() => {
		runDailyWorkAnalysis.mockReset().mockResolvedValue(undefined);
		sendOperatorErrorDigests.mockReset().mockResolvedValue({
			sent: 0,
			failed: 0,
		});
	});

	it.each([
		{
			label: "the flag is absent",
			FEATURE_FLAGS: undefined,
			hasDatabase: true,
			expectedSent: false,
		},
		{
			label: "the flag is not in the list",
			FEATURE_FLAGS: "manual,password-reset",
			hasDatabase: true,
			expectedSent: false,
		},
		{
			label: "only a longer flag name matches",
			FEATURE_FLAGS: "error-notification-preview",
			hasDatabase: true,
			expectedSent: false,
		},
		{
			label: "the flag is on but there is no database binding",
			FEATURE_FLAGS: "error-notification",
			hasDatabase: false,
			expectedSent: false,
		},
		{
			label: "the flag is on and the database is bound",
			FEATURE_FLAGS: "manual, error-notification",
			hasDatabase: true,
			expectedSent: true,
		},
	])(
		"sends the operator digest only when $label",
		async ({ FEATURE_FLAGS, hasDatabase, expectedSent }) => {
			const environment: Record<string, unknown> = {
				FEATURE_FLAGS,
				OPERATOR_NOTIFICATION_ADDRESS: "operator.test@example.test",
			};
			if (hasDatabase) environment.DB = {};

			await scheduled({ scheduledTime }, environment);

			expect(runDailyWorkAnalysis).toHaveBeenCalledTimes(1);
			expect(runDailyWorkAnalysis).toHaveBeenCalledWith(
				environment,
				scheduledTime,
			);
			expect(sendOperatorErrorDigests).toHaveBeenCalledTimes(
				expectedSent ? 1 : 0,
			);
			if (expectedSent)
				expect(sendOperatorErrorDigests).toHaveBeenCalledWith(
					expect.objectContaining({
						operatorAddress: "operator.test@example.test",
						mailSender: expect.any(Object),
						digestRepository: expect.any(Object),
					}),
				);
		},
	);
});
