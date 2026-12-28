import { ManualListPanel } from "./ManualListPanel";

export default {
	title: "Manual/ManualListPanel",
	component: ManualListPanel,
};

const items = [
	{ manualId: "manual-demo-1", workName: "Fictional month-end close" },
	{ manualId: "manual-demo-2", workName: "Fictional invoice entry" },
];

export const Default = {
	args: {
		items,
		selectedManualId: "manual-demo-1",
		onSelect: () => undefined,
	},
};

export const Empty = {
	args: {
		items: [],
		selectedManualId: null,
		onSelect: () => undefined,
	},
};
