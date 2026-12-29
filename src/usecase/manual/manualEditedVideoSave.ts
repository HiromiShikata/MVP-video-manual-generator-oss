import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { ManualId } from "../../domain/shared/ids";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import { checkManualAccess } from "./manualAccess";
import type {
	ManualDocumentStore,
	ManualLookup,
	ManualRepository,
	ManualVideoStore,
} from "./manualPorts";

export type ManualEditedVideoSaveDependencies = {
	manualLookup: ManualLookup;
	userDirectory: UserDirectory;
	featureFlags: ReadonlySet<string>;
	manualRepository: Pick<
		ManualRepository,
		"listManualVersionsByManualId" | "saveManualVersion" | "deleteManualVersion"
	> & {
		deleteManualVersion: NonNullable<ManualRepository["deleteManualVersion"]>;
		updateManualVersionArtifactKinds: NonNullable<
			ManualRepository["updateManualVersionArtifactKinds"]
		>;
	};
	manualDocumentStore: Pick<
		ManualDocumentStore,
		"findManualDocument" | "saveManualDocument"
	>;
	manualVideoStore: ManualVideoStore;
	manualClock: { now(): string };
};

export type ManualEditedVideoSaveInput = {
	viewer: User;
	manualId: ManualId;
	sourceManualVersionNumber: number;
	webmBytes: Uint8Array;
	voiceIncluded: boolean;
};

export type ManualEditedVideoSaveResult =
	| { status: "ok"; manualVersionNumber: number }
	| { status: "notFound" | "notAllowed" | "versionNotFound" }
	| { status: "error"; reason: "emptyVideo" | "notWebm" };

const webmHeader = [0x1a, 0x45, 0xdf, 0xa3];

const deleteReservedManualVersionOrThrow = async (
	manualRepository: ManualEditedVideoSaveDependencies["manualRepository"],
	manualId: ManualId,
	manualVersionNumber: number,
	originalError: unknown,
): Promise<never> => {
	try {
		await manualRepository.deleteManualVersion({
			manualId,
			manualVersionNumber,
		});
	} catch {
		throw new Error(
			`reserved version could not be removed (manual id: ${manualId}, version: ${manualVersionNumber})`,
			{ cause: originalError },
		);
	}
	throw originalError;
};

export const manualEditedVideoSave = async (
	deps: ManualEditedVideoSaveDependencies,
	input: ManualEditedVideoSaveInput,
): Promise<ManualEditedVideoSaveResult> => {
	const access = await checkManualAccess(
		deps,
		input.viewer,
		input.manualId,
		deps.featureFlags,
	);
	if (access !== "ok") return { status: access };
	const versions = await deps.manualRepository.listManualVersionsByManualId({
		manualId: input.manualId,
	});
	const sourceVersion = versions.find(
		(version) =>
			version.manualVersionNumber === input.sourceManualVersionNumber,
	);
	if (!sourceVersion) return { status: "versionNotFound" };
	if (input.webmBytes.length === 0)
		return { status: "error", reason: "emptyVideo" };
	if (!webmHeader.every((byte, index) => input.webmBytes[index] === byte))
		return { status: "error", reason: "notWebm" };
	const manualVersionNumber =
		Math.max(0, ...versions.map((version) => version.manualVersionNumber)) + 1;
	const sourceArtifactKinds = sourceVersion.artifactKinds.filter(
		(kind) => kind !== "video",
	);
	await deps.manualRepository.saveManualVersion({
		manualId: input.manualId,
		manualVersionNumber,
		createdAt: deps.manualClock.now() as ManualVersion["createdAt"],
		artifactKinds: [...sourceArtifactKinds],
	});
	try {
		await deps.manualVideoStore.saveManualVideo({
			manualId: input.manualId,
			manualVersionNumber,
			bytes: input.webmBytes,
			voiceIncluded: input.voiceIncluded,
		});
	} catch (error) {
		await deleteReservedManualVersionOrThrow(
			deps.manualRepository,
			input.manualId,
			manualVersionNumber,
			error,
		);
	}
	const document = await deps.manualDocumentStore.findManualDocument({
		manualId: input.manualId,
		manualVersionNumber: input.sourceManualVersionNumber,
	});
	if (document) {
		try {
			await deps.manualDocumentStore.saveManualDocument({
				manualId: input.manualId,
				manualVersionNumber,
				document,
			});
		} catch (error) {
			await deleteReservedManualVersionOrThrow(
				deps.manualRepository,
				input.manualId,
				manualVersionNumber,
				error,
			);
		}
	}
	try {
		await deps.manualRepository.updateManualVersionArtifactKinds({
			manualId: input.manualId,
			manualVersionNumber,
			artifactKinds: [
				...new Set([...sourceVersion.artifactKinds, "video"]),
			] as ManualVersion["artifactKinds"],
		});
	} catch (error) {
		await deleteReservedManualVersionOrThrow(
			deps.manualRepository,
			input.manualId,
			manualVersionNumber,
			error,
		);
	}
	return { status: "ok", manualVersionNumber };
};
