export const editedManualVideoObjectKey = (
	manualId: string,
	manualVersionNumber: number,
	voiceIncluded = true,
): string =>
	`manuals/${manualId}/versions/${manualVersionNumber}/${voiceIncluded ? "edited" : "edited-silent"}.webm`;

export const manualVideoSourceForViewer = (input: {
	manualId: string;
	manualVersionNumber: number;
	artifactKinds: ("video" | "document")[];
}): { objectKey: string } | null =>
	input.artifactKinds.includes("video")
		? {
				objectKey: editedManualVideoObjectKey(
					input.manualId,
					input.manualVersionNumber,
				),
			}
		: null;
