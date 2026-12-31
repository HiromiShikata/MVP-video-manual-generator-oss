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

const failedItem = {
	workId: "work-demo-3",
	workName: "Fictional expense settlement",
	message:
		"手順書を作れなかったため、少し時間をおいて、もう一度作ってください。",
	generating: false,
};

export const Failed = {
	args: {
		items,
		failedItems: [failedItem],
		selectedManualId: "manual-demo-1",
		onSelect: () => undefined,
		onRetry: () => undefined,
	},
};

export const Generating = {
	args: {
		items,
		failedItems: [{ ...failedItem, generating: true }],
		selectedManualId: "manual-demo-1",
		onSelect: () => undefined,
		onRetry: () => undefined,
	},
};
