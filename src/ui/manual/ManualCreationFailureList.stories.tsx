import { ManualCreationFailureList } from "./ManualListPanel";

export default {
	title: "Manual/ManualCreationFailureList",
	component: ManualCreationFailureList,
};

const failedItem = {
	workId: "work-demo-3",
	workName: "Fictional expense settlement",
	message:
		"手順書を作れなかったため、少し時間をおいて、もう一度作ってください。",
	generating: false,
};

export const Default = {
	args: {
		failedItems: [failedItem],
		onRetry: () => undefined,
	},
};

export const Generating = {
	args: {
		failedItems: [{ ...failedItem, generating: true }],
		onRetry: () => undefined,
	},
};
