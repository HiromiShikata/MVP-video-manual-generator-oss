import type { ManualId } from "../../domain/shared/ids";
import { VideoEditPanel } from "./VideoEditPanel";

export default {
	title: "Manual/VideoEditPanel",
	component: VideoEditPanel,
};

export const Empty = {
	args: {
		draft: {
			editAction: "cut" as const,
			startOffsetSeconds: 0,
			endOffsetSeconds: 0,
		},
		recordingDurationSeconds: 600,
		onDraftChange: () => undefined,
		onSubmit: () => undefined,
		appliedEdits: [],
		manualVersionNumber: 0,
	},
};

export const WithAppliedEdits = {
	args: {
		draft: {
			editAction: "blackout" as const,
			startOffsetSeconds: 65,
			endOffsetSeconds: 125,
		},
		recordingDurationSeconds: 600,
		onDraftChange: () => undefined,
		onSubmit: () => undefined,
		appliedEdits: [
			{
				manualId: "manual-story" as ManualId,
				manualVersionNumber: 2,
				editAction: "cut" as const,
				startOffsetSeconds: 10,
				endOffsetSeconds: 20,
				appliedAt: null,
			},
		],
		manualVersionNumber: 2,
	},
};
