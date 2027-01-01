import { ManualListPanel } from "./ManualListPanel";

export default {
	title: "Manual/ManualListPanel",
	component: ManualListPanel,
};

const items = [
	{
		manualId: "manual-demo-1",
		workName: "Fictional month-end close",
		readingStatus: {
			currentVersionNumber: 3,
			viewerReadAt: "2026-12-10T03:00:00Z",
		},
	},
	{
		manualId: "manual-demo-2",
		workName: "Fictional invoice entry",
		readingStatus: { currentVersionNumber: 2, viewerReadAt: null },
	},
];

export const Default = {
	args: {
		items,
		selectedManualId: "manual-demo-1",
		onSelect: () => undefined,
		showReadingStatus: true,
	},
};

export const Empty = {
	args: {
		items: [],
		selectedManualId: null,
		onSelect: () => undefined,
	},
};
