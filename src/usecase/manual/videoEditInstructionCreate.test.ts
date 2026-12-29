import { describe, expect, it, vi } from "vitest";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId, TenantId, UserId } from "../../domain/shared/ids";
import type { CountOperationResult } from "../../domain/usage/UsageCount";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import type {
	ConsumeDailyOperation,
	ManualLookup,
	ManualRepository,
} from "./manualPorts";
import { videoEditInstructionCreate } from "./videoEditInstructionCreate";

const emptyUserDirectory: UserDirectory = {
	findUserById: async () => null,
	listUsersByTenantId: async () => [],
	listPositionsByTenantId: async () => [],
	listRolesByTenantId: async () => [],
	listSuperUserRoles: async () => [],
};

const manualId = "manual-1" as ManualId;
const tenantId = "tenant-1" as TenantId;
const otherTenantId = "tenant-2" as TenantId;
const viewerId = "user-1" as UserId;
const version: ManualVersion = {
	manualId,
	manualVersionNumber: 1,
	createdAt: "2026-12-23T00:00:00.000Z" as ManualVersion["createdAt"],
	artifactKinds: ["video", "document"],
};

const viewer = (
	accountStatus: User["accountStatus"] = "active",
	userTenantId = tenantId,
): User => ({
	userId: viewerId,
	tenantId: userTenantId,
	displayName: "Viewer",
	loginEmail: "viewer@example.com",
	roleIds: [],
	userOrganizationPositions: [],
	userOrganizations: [],
	accountStatus,
});

const setup = (
	options: {
		manual?: boolean;
		manualTenantId?: TenantId | null;
		consumeResult?: "counted" | "limitReached";
	} = {},
) => {
	const savedInstructions: unknown[] = [];
	const consumeCalls: unknown[] = [];
	const lookup: ManualLookup = {
		findManualById: vi.fn(async () =>
			options.manual === false
				? null
				: { manualId, workId: "work-1", voiceReuseAllowed: false },
		),
		listManualSourceRecorderUserIds: async () => [],
		findManualTenantId: vi.fn(async () =>
			options.manualTenantId === undefined ? tenantId : options.manualTenantId,
		),
	};
	const repository: Pick<
		ManualRepository,
		"listManualVersionsByManualId" | "saveVideoEditInstruction"
	> = {
		listManualVersionsByManualId: vi.fn(async () => [version]),
		saveVideoEditInstruction: vi.fn(async (instruction) => {
			savedInstructions.push(instruction);
		}),
	};
	const consumeDailyOperation = vi.fn<ConsumeDailyOperation>(
		async (call): Promise<CountOperationResult> => {
			consumeCalls.push(call);
			return options.consumeResult === "limitReached"
				? {
						status: "limitReached",
						usageCount: {
							userId: viewerId,
							usageDayJst: "2026-12-23",
							countedOperationCount: 10,
							dailyLimit: 10,
						},
					}
				: {
						status: "counted",
						usageCount: {
							userId: viewerId,
							usageDayJst: "2026-12-23",
							countedOperationCount: 1,
							dailyLimit: 10,
						},
					};
		},
	);
	return {
		lookup,
		repository,
		consumeDailyOperation,
		savedInstructions,
		consumeCalls,
	};
};

const input = (
	overrides: Partial<Parameters<typeof videoEditInstructionCreate>[1]> = {},
) => ({
	viewer: viewer(),
	manualId,
	manualVersionNumber: 1,
	editAction: "cut",
	startOffsetSeconds: 10,
	endOffsetSeconds: 20,
	occurredAt: "2026-12-23T01:00:00.000Z" as ManualVersion["createdAt"],
	...overrides,
});

describe("videoEditInstructionCreate", () => {
	it.each(["cut", "blackout"])(
		"saves a valid %s instruction and consumes exactly one daily operation",
		async (editAction) => {
			const {
				lookup,
				repository,
				consumeDailyOperation,
				savedInstructions,
				consumeCalls,
			} = setup();
			const result = await videoEditInstructionCreate(
				{
					manualLookup: lookup,
					userDirectory: emptyUserDirectory,
					featureFlags: new Set<string>(),
					manualRepository: repository,
					consumeDailyOperation,
				},
				input({ editAction }),
			);
			expect(result.status).toBe("ok");
			expect(savedInstructions).toHaveLength(1);
			expect(consumeCalls).toHaveLength(1);
			expect(consumeCalls[0]).toEqual(
				expect.objectContaining({
					userId: viewerId,
					operation: "requestVideoEdit",
				}),
			);
		},
	);

	it.each([
		[
			"negative range",
			{ startOffsetSeconds: -1, endOffsetSeconds: 20 },
			"negativeOffset",
		],
		[
			"inverted range",
			{ startOffsetSeconds: 20, endOffsetSeconds: 10 },
			"invalidRange",
		],
		["unknown action", { editAction: "blur" }, "unknownEditAction"],
	] as const)(
		"rejects %s without consuming or saving",
		async (_name, overrides, reason) => {
			const {
				lookup,
				repository,
				consumeDailyOperation,
				savedInstructions,
				consumeCalls,
			} = setup();
			const result = await videoEditInstructionCreate(
				{
					manualLookup: lookup,
					userDirectory: emptyUserDirectory,
					featureFlags: new Set<string>(),
					manualRepository: repository,
					consumeDailyOperation,
				},
				input(overrides),
			);
			expect(result).toEqual({ status: "error", reason });
			expect(consumeCalls).toHaveLength(0);
			expect(savedInstructions).toHaveLength(0);
		},
	);

	it.each([
		["another tenant", viewer("active", otherTenantId)],
		["inactive account", viewer("stopped")],
	])("refuses %s without consuming or saving", async (_name, refusedViewer) => {
		const {
			lookup,
			repository,
			consumeDailyOperation,
			savedInstructions,
			consumeCalls,
		} = setup();
		const result = await videoEditInstructionCreate(
			{
				manualLookup: lookup,
				userDirectory: emptyUserDirectory,
				featureFlags: new Set<string>(),
				manualRepository: repository,
				consumeDailyOperation,
			},
			input({ viewer: refusedViewer }),
		);
		expect(result).toEqual({ status: "notAllowed" });
		expect(consumeCalls).toHaveLength(0);
		expect(savedInstructions).toHaveLength(0);
	});

	it("refuses at the daily limit without saving", async () => {
		const {
			lookup,
			repository,
			consumeDailyOperation,
			savedInstructions,
			consumeCalls,
		} = setup({ consumeResult: "limitReached" });
		const result = await videoEditInstructionCreate(
			{
				manualLookup: lookup,
				userDirectory: emptyUserDirectory,
				featureFlags: new Set<string>(),
				manualRepository: repository,
				consumeDailyOperation,
			},
			input(),
		);
		expect(result).toEqual({ status: "error", reason: "dailyLimitReached" });
		expect(consumeCalls).toHaveLength(1);
		expect(savedInstructions).toHaveLength(0);
	});

	it("propagates the save error and consumes one daily operation", async () => {
		const setupResult = setup();
		const saveError = new Error("save failed");
		(
			setupResult.repository.saveVideoEditInstruction as ReturnType<
				typeof vi.fn
			>
		).mockRejectedValueOnce(saveError);

		await expect(
			videoEditInstructionCreate(
				{
					manualLookup: setupResult.lookup,
					userDirectory: emptyUserDirectory,
					featureFlags: new Set<string>(),
					manualRepository: setupResult.repository,
					consumeDailyOperation: setupResult.consumeDailyOperation,
				},
				input(),
			),
		).rejects.toBe(saveError);
		expect(setupResult.consumeCalls).toHaveLength(1);
		expect(setupResult.consumeDailyOperation).toHaveBeenCalledTimes(1);
	});
});
