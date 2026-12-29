import { describe, expect, it, vi } from "vitest";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId, TenantId, UserId } from "../../domain/shared/ids";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import { manualFeedbackCreate } from "./manualFeedbackCreate";
import type { ManualLookup, ManualRepository } from "./manualPorts";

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

const version: ManualVersion = {
	manualId,
	manualVersionNumber: 1,
	createdAt: "2026-12-23T00:00:00.000Z" as ManualVersion["createdAt"],
	artifactKinds: ["video", "document"],
};

const setup = (
	overrides: {
		manual?: boolean;
		manualTenantId?: TenantId | null;
		versions?: ManualVersion[];
	} = {},
) => {
	const savedFeedbacks: unknown[] = [];
	const lookup: ManualLookup = {
		findManualById: vi.fn(async () =>
			overrides.manual === false
				? null
				: { manualId, workId: "work-1", voiceReuseAllowed: false },
		),
		listManualSourceRecorderUserIds: async () => [],
		findManualTenantId: vi.fn(async () =>
			overrides.manualTenantId === undefined
				? tenantId
				: overrides.manualTenantId,
		),
	};
	const repository: Pick<
		ManualRepository,
		"listManualVersionsByManualId" | "saveManualFeedback"
	> = {
		listManualVersionsByManualId: vi.fn(
			async () => overrides.versions ?? [version],
		),
		saveManualFeedback: vi.fn(async (feedback) => {
			savedFeedbacks.push(feedback);
		}),
	};
	return { lookup, repository, savedFeedbacks };
};

const input = (feedbackText: string) => ({
	viewer: viewer(),
	manualId,
	manualVersionNumber: 1,
	feedbackText,
	submittedAt: "2026-12-23T01:00:00.000Z" as ManualVersion["createdAt"],
});

describe("manualFeedbackCreate", () => {
	it("saves feedback from an active same-tenant viewer without consuming a daily operation", async () => {
		const { lookup, repository, savedFeedbacks } = setup();
		const result = await manualFeedbackCreate(
			{
				manualLookup: lookup,
				userDirectory: emptyUserDirectory,
				featureFlags: new Set<string>(),
				manualRepository: repository,
			},
			input("説明を補足してください"),
		);
		expect(result.status).toBe("ok");
		expect(savedFeedbacks).toHaveLength(1);
		expect(repository.saveManualFeedback).toHaveBeenCalledWith(
			expect.objectContaining({
				feedbackText: "説明を補足してください",
				authorUserId: viewerId,
			}),
		);
	});

	it.each(["", "   ", "\n\t"])(
		"rejects %j feedback without saving",
		async (feedbackText) => {
			const { lookup, repository, savedFeedbacks } = setup();
			const result = await manualFeedbackCreate(
				{
					manualLookup: lookup,
					userDirectory: emptyUserDirectory,
					featureFlags: new Set<string>(),
					manualRepository: repository,
				},
				input(feedbackText),
			);
			expect(result).toEqual({ status: "emptyFeedbackText" });
			expect(savedFeedbacks).toHaveLength(0);
		},
	);

	it("refuses a viewer from another tenant without saving", async () => {
		const { lookup, repository, savedFeedbacks } = setup();
		const result = await manualFeedbackCreate(
			{
				manualLookup: lookup,
				userDirectory: emptyUserDirectory,
				featureFlags: new Set<string>(),
				manualRepository: repository,
			},
			{ ...input("feedback"), viewer: viewer("active", otherTenantId) },
		);
		expect(result).toEqual({ status: "notAllowed" });
		expect(savedFeedbacks).toHaveLength(0);
	});

	it("returns notFound when the manual is missing", async () => {
		const { lookup, repository, savedFeedbacks } = setup({ manual: false });
		const result = await manualFeedbackCreate(
			{
				manualLookup: lookup,
				userDirectory: emptyUserDirectory,
				featureFlags: new Set<string>(),
				manualRepository: repository,
			},
			input("feedback"),
		);
		expect(result).toEqual({ status: "notFound" });
		expect(savedFeedbacks).toHaveLength(0);
	});

	it("returns versionNotFound when the manual version is missing", async () => {
		const { lookup, repository, savedFeedbacks } = setup({ versions: [] });
		const result = await manualFeedbackCreate(
			{
				manualLookup: lookup,
				userDirectory: emptyUserDirectory,
				featureFlags: new Set<string>(),
				manualRepository: repository,
			},
			input("feedback"),
		);
		expect(result).toEqual({ status: "versionNotFound" });
		expect(savedFeedbacks).toHaveLength(0);
	});
});
