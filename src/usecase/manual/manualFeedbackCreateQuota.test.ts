import { describe, expect, it } from "vitest";
import type { ManualFeedback } from "../../domain/manual/ManualFeedback";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId, UserId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { CountOperationResult } from "../../domain/usage/UsageCount";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import { manualFeedbackCreate } from "./manualFeedbackCreate";

const emptyUserDirectory: UserDirectory = {
	findUserById: async () => null,
	listUsersByTenantId: async () => [],
	listPositionsByTenantId: async () => [],
	listRolesByTenantId: async () => [],
	listSuperUserRoles: async () => [],
};

const manualId = "manual-1" as ManualId;
const viewer = {
	userId: "user-1" as UserId,
	tenantId: "tenant-1",
	accountStatus: "active",
	permissions: [],
} as unknown as User;

const createFakes = (consumeStatus: "counted" | "limitReached") => {
	const saved: ManualFeedback[] = [];
	const consumed: string[] = [];
	return {
		saved,
		consumed,
		deps: {
			userDirectory: emptyUserDirectory,
			featureFlags: new Set<string>(),
			manualLookup: {
				findManualById: async () => ({
					manualId,
					workId: "work-1",
					voiceReuseAllowed: false,
				}),
				listManualSourceRecorderUserIds: async () => [],
				findManualTenantId: async () => "tenant-1" as never,
			},
			manualRepository: {
				listManualVersionsByManualId: async (): Promise<ManualVersion[]> => [
					{
						manualId,
						manualVersionNumber: 1,
						createdAt: "2026-12-25T00:00:00Z" as UtcIso8601,
						artifactKinds: ["document"],
					},
				],
				saveManualFeedback: async (feedback: ManualFeedback) => {
					saved.push(feedback);
				},
			},
			consumeDailyOperation: async (input: { operation: string }) => {
				consumed.push(input.operation);
				return {
					status: consumeStatus,
					usageCount: {} as never,
				} as CountOperationResult;
			},
		},
	};
};

const input = {
	viewer,
	manualId,
	manualVersionNumber: 1,
	feedbackText: "黒塗りにしてください",
	submittedAt: "2026-12-26T02:00:00Z" as UtcIso8601,
};

describe("manualFeedbackCreate daily operation count", () => {
	it.each([
		{
			name: "counts one regenerateManual and saves the feedback when under the limit",
			consumeStatus: "counted" as const,
			expectedStatus: "ok",
			expectedConsumed: ["regenerateManual"],
			expectedSavedCount: 1,
		},
		{
			name: "returns dailyLimitReached and saves nothing when the limit is reached",
			consumeStatus: "limitReached" as const,
			expectedStatus: "dailyLimitReached",
			expectedConsumed: ["regenerateManual"],
			expectedSavedCount: 0,
		},
	])(
		"$name",
		async ({
			consumeStatus,
			expectedStatus,
			expectedConsumed,
			expectedSavedCount,
		}) => {
			const fakes = createFakes(consumeStatus);
			const result = await manualFeedbackCreate(fakes.deps, input);
			expect(result.status).toBe(expectedStatus);
			expect(fakes.consumed).toEqual(expectedConsumed);
			expect(fakes.saved.length).toBe(expectedSavedCount);
		},
	);
});
