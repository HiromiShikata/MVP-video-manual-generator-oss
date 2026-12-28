import type { UtcIso8601 } from "../shared/UtcIso8601";
import type { ManualId } from "../shared/ids";

export interface ManualVersion {
	manualId: ManualId;
	manualVersionNumber: number;
	createdAt: UtcIso8601;
	artifactKinds: ("video" | "document")[];
}

export const createFirstManualVersion = (
	manualId: ManualId,
	createdAt: UtcIso8601,
): ManualVersion => ({
	manualId,
	manualVersionNumber: 1,
	createdAt,
	artifactKinds: [],
});

export const appendManualVersion = (
	existingVersions: ManualVersion[],
	manualId: ManualId,
	createdAt: UtcIso8601,
): ManualVersion => ({
	manualId,
	manualVersionNumber:
		existingVersions.length === 0
			? 1
			: Math.max(
					...existingVersions.map(
						(existingVersion) => existingVersion.manualVersionNumber,
					),
				) + 1,
	createdAt,
	artifactKinds: [],
});
