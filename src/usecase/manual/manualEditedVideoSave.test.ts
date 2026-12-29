import { describe, expect, it, vi } from "vitest";
import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId, TenantId, UserId } from "../../domain/shared/ids";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import { manualEditedVideoSave as implementation } from "./manualEditedVideoSave";

const emptyUserDirectory: UserDirectory = {
	findUserById: async () => null,
	listUsersByTenantId: async () => [],
	listPositionsByTenantId: async () => [],
	listRolesByTenantId: async () => [],
	listSuperUserRoles: async () => [],
};

type SaveDependencies = Parameters<typeof implementation>[0] & {
	manualDocumentStore: {
		findManualDocument(input: {
			manualId: ManualId;
			manualVersionNumber: number;
		}): Promise<ManualDocument | null>;
		saveManualDocument(input: {
			manualId: ManualId;
			manualVersionNumber: number;
			document: ManualDocument;
		}): Promise<void>;
	};
};

type SaveFunction = (
	deps: SaveDependencies,
	input: Parameters<typeof implementation>[1],
) => ReturnType<typeof implementation>;

const manualEditedVideoSave = implementation as unknown as SaveFunction;

const manualId = "manual-1" as ManualId;
const tenantId = "tenant-1" as TenantId;
const otherTenantId = "tenant-2" as TenantId;
const viewerId = "user-1" as UserId;
const existingVersions: ManualVersion[] = [
	{
		manualId,
		manualVersionNumber: 1,
		createdAt: "2026-12-23T00:00:00.000Z" as ManualVersion["createdAt"],
		artifactKinds: ["document"],
	},
	{
		manualId,
		manualVersionNumber: 4,
		createdAt: "2026-12-23T00:01:00.000Z" as ManualVersion["createdAt"],
		artifactKinds: ["video"],
	},
];

const viewer = (
	userTenantId = tenantId,
	accountStatus: User["accountStatus"] = "active",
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
		versions?: ManualVersion[];
		document?: ManualDocument | null;
		rejectSaveVersion?: Error;
		rejectSaveVideo?: Error;
		rejectSaveDocument?: Error;
		rejectUpdateArtifactKinds?: Error;
	} = {},
) => {
	const savedVersions: ManualVersion[] = [];
	const calls: string[] = [];
	const manualVideoStore = {
		saveManualVideo: vi.fn(async () => {
			calls.push("saveManualVideo");
			if (options.rejectSaveVideo) throw options.rejectSaveVideo;
		}),
	};
	const manualRepository = {
		listManualVersionsByManualId: vi.fn(
			async () => options.versions ?? existingVersions,
		),
		saveManualVersion: vi.fn(async (version: ManualVersion) => {
			calls.push("saveManualVersion");
			if (options.rejectSaveVersion) throw options.rejectSaveVersion;
			savedVersions.push(version);
		}),
		deleteManualVersion: vi.fn(
			async (input: { manualId: ManualId; manualVersionNumber: number }) => {
				calls.push("deleteManualVersion");
				void input;
			},
		),
		updateManualVersionArtifactKinds: vi.fn(
			async (input: { artifactKinds: ManualVersion["artifactKinds"] }) => {
				calls.push("updateManualVersionArtifactKinds");
				void input;
				if (options.rejectUpdateArtifactKinds)
					throw options.rejectUpdateArtifactKinds;
			},
		),
	};
	const manualDocumentStore = {
		findManualDocument: vi.fn(async () => options.document ?? null),
		saveManualDocument: vi.fn(async () => {
			calls.push("saveManualDocument");
			if (options.rejectSaveDocument) throw options.rejectSaveDocument;
		}),
	};
	return {
		userDirectory: emptyUserDirectory,
		featureFlags: new Set<string>(),
		manualLookup: {
			findManualById: vi.fn(async () =>
				options.manual === false
					? null
					: { manualId, workId: "work-1", voiceReuseAllowed: false },
			),
			listManualSourceRecorderUserIds: async () => [],
			findManualTenantId: vi.fn(async () => options.manualTenantId ?? tenantId),
		},
		manualRepository,
		manualDocumentStore,
		manualVideoStore,
		manualClock: { now: vi.fn(() => "2026-12-23T02:00:00.000Z") },
		savedVersions,
		calls,
	};
};

const input = (
	overrides: Partial<Parameters<typeof implementation>[1]> = {},
) => ({
	viewer: viewer(),
	manualId,
	sourceManualVersionNumber: 1,
	webmBytes: new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01]),
	voiceIncluded: false,
	...overrides,
});

describe("manualEditedVideoSave", () => {
	it.each([
		["missing manual", { manual: false }, { status: "notFound" }],
		[
			"different tenant",
			{ manualTenantId: otherTenantId },
			{ status: "notAllowed" },
		],
	] as const)("rejects %s without saving", async (_name, options, expected) => {
		const deps = setup(options);
		const result = await manualEditedVideoSave(deps, input());

		expect(result).toEqual(expected);
		expect(deps.manualVideoStore.saveManualVideo).not.toHaveBeenCalled();
		expect(deps.manualRepository.saveManualVersion).not.toHaveBeenCalled();
	});

	it("returns versionNotFound without saving when the source version is absent", async () => {
		const deps = setup();
		const result = await manualEditedVideoSave(
			deps,
			input({ sourceManualVersionNumber: 99 }),
		);

		expect(result).toEqual({ status: "versionNotFound" });
		expect(deps.manualVideoStore.saveManualVideo).not.toHaveBeenCalled();
		expect(deps.manualRepository.saveManualVersion).not.toHaveBeenCalled();
	});

	it.each([
		["emptyVideo", new Uint8Array()],
		["notWebm", new Uint8Array([0, 1, 2, 3])],
	] as const)("returns error %s without saving", async (reason, webmBytes) => {
		const deps = setup();
		const result = await manualEditedVideoSave(deps, input({ webmBytes }));

		expect(result).toEqual({ status: "error", reason });
		expect(deps.manualVideoStore.saveManualVideo).not.toHaveBeenCalled();
		expect(deps.manualRepository.saveManualVersion).not.toHaveBeenCalled();
	});

	it("saves the video before the document-bearing next version", async () => {
		const document = {} as ManualDocument;
		const deps = setup({ document });
		const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x99]);
		const result = await manualEditedVideoSave(deps, input({ webmBytes }));

		expect(result).toEqual({ status: "ok", manualVersionNumber: 5 });
		expect(deps.calls).toEqual([
			"saveManualVersion",
			"saveManualVideo",
			"saveManualDocument",
			"updateManualVersionArtifactKinds",
		]);
		expect(deps.manualRepository.deleteManualVersion).not.toHaveBeenCalled();
		expect(deps.manualDocumentStore.findManualDocument).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 1,
		});
		expect(deps.manualDocumentStore.saveManualDocument).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 5,
			document,
		});
		expect(deps.manualVideoStore.saveManualVideo).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 5,
			bytes: webmBytes,
			voiceIncluded: false,
		});
		expect(deps.savedVersions).toEqual([
			{
				manualId,
				manualVersionNumber: 5,
				createdAt: "2026-12-23T02:00:00.000Z",
				artifactKinds: ["document"],
			},
		]);
		expect(
			deps.manualRepository.updateManualVersionArtifactKinds,
		).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 5,
			artifactKinds: ["document", "video"],
		});
	});

	it("saves only video when the source has no document", async () => {
		const versions = existingVersions.map((version) =>
			version.manualVersionNumber === 1
				? { ...version, artifactKinds: [] }
				: version,
		);
		const deps = setup({ versions });
		const result = await manualEditedVideoSave(deps, input());

		expect(result).toEqual({ status: "ok", manualVersionNumber: 5 });
		expect(deps.manualDocumentStore.findManualDocument).toHaveBeenCalledOnce();
		expect(deps.manualDocumentStore.saveManualDocument).not.toHaveBeenCalled();
		expect(deps.savedVersions[0]?.artifactKinds).toEqual([]);
		expect(deps.calls).toEqual([
			"saveManualVersion",
			"saveManualVideo",
			"updateManualVersionArtifactKinds",
		]);
		expect(deps.manualRepository.deleteManualVersion).not.toHaveBeenCalled();
		expect(
			deps.manualRepository.updateManualVersionArtifactKinds,
		).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 5,
			artifactKinds: ["video"],
		});
	});

	it("does not save a document or video when saving the version fails", async () => {
		const error = new Error("version save failed");
		const deps = setup({
			document: {} as ManualDocument,
			rejectSaveVersion: error,
		});

		await expect(manualEditedVideoSave(deps, input())).rejects.toBe(error);
		expect(deps.manualDocumentStore.saveManualDocument).not.toHaveBeenCalled();
		expect(deps.manualVideoStore.saveManualVideo).not.toHaveBeenCalled();
		expect(deps.calls).toEqual(["saveManualVersion"]);
		expect(deps.manualRepository.deleteManualVersion).not.toHaveBeenCalled();
		expect(
			deps.manualRepository.updateManualVersionArtifactKinds,
		).not.toHaveBeenCalled();
	});

	it("propagates a video save failure without updating artifact kinds", async () => {
		const error = new Error("video save failed");
		const deps = setup({
			document: {} as ManualDocument,
			rejectSaveVideo: error,
		});

		await expect(manualEditedVideoSave(deps, input())).rejects.toBe(error);
		expect(deps.calls).toEqual([
			"saveManualVersion",
			"saveManualVideo",
			"deleteManualVersion",
		]);
		expect(deps.manualRepository.deleteManualVersion).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 5,
		});
		expect(deps.manualDocumentStore.saveManualDocument).not.toHaveBeenCalled();
		expect(
			deps.manualRepository.updateManualVersionArtifactKinds,
		).not.toHaveBeenCalled();
	});

	it("deletes the reserved version when saving the document fails", async () => {
		const error = new Error("document save failed");
		const deps = setup({
			document: {} as ManualDocument,
			rejectSaveDocument: error,
		});

		await expect(manualEditedVideoSave(deps, input())).rejects.toBe(error);
		expect(deps.calls).toEqual([
			"saveManualVersion",
			"saveManualVideo",
			"saveManualDocument",
			"deleteManualVersion",
		]);
		expect(deps.manualRepository.deleteManualVersion).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 5,
		});
		expect(
			deps.manualRepository.updateManualVersionArtifactKinds,
		).not.toHaveBeenCalled();
	});

	it("deletes the reserved version when updating artifact kinds fails", async () => {
		const error = new Error("artifact kinds update failed");
		const deps = setup({ rejectUpdateArtifactKinds: error });

		await expect(manualEditedVideoSave(deps, input())).rejects.toBe(error);
		expect(deps.calls).toEqual([
			"saveManualVersion",
			"saveManualVideo",
			"updateManualVersionArtifactKinds",
			"deleteManualVersion",
		]);
		expect(deps.manualVideoStore.saveManualVideo).toHaveBeenCalledOnce();
		expect(deps.manualRepository.deleteManualVersion).toHaveBeenCalledOnce();
		expect(deps.manualRepository.deleteManualVersion).toHaveBeenCalledWith({
			manualId,
			manualVersionNumber: 5,
		});
	});

	it("reports the original video error when deleting the reserved version fails", async () => {
		const saveError = new Error("video save failed");
		const deleteError = new Error("delete failed");
		const deps = setup({
			document: {} as ManualDocument,
			rejectSaveVideo: saveError,
		});
		deps.manualRepository.deleteManualVersion.mockRejectedValue(deleteError);

		let rejection: unknown;
		try {
			await manualEditedVideoSave(deps, input());
		} catch (error) {
			rejection = error;
		}

		expect(rejection).toBeInstanceOf(Error);
		expect((rejection as Error).message).toContain("reserved version");
		expect((rejection as Error & { cause: unknown }).cause).toBe(saveError);
		expect(deps.manualRepository.deleteManualVersion).toHaveBeenCalledOnce();
	});

	it("reports the original artifact kinds error when deleting the reserved version fails", async () => {
		const updateError = new Error("artifact kinds update failed");
		const deleteError = new Error("delete failed");
		const deps = setup({ rejectUpdateArtifactKinds: updateError });
		deps.manualRepository.deleteManualVersion.mockRejectedValue(deleteError);

		let rejection: unknown;
		try {
			await manualEditedVideoSave(deps, input());
		} catch (error) {
			rejection = error;
		}

		expect(rejection).toBeInstanceOf(Error);
		expect((rejection as Error).message).toContain("reserved version");
		expect((rejection as Error & { cause: unknown }).cause).toBe(updateError);
		expect(deps.manualRepository.deleteManualVersion).toHaveBeenCalledOnce();
	});
});
