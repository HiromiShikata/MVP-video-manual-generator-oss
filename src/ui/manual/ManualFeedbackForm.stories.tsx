import { ManualFeedbackForm } from "./ManualFeedbackForm";

export default {
	title: "Manual/ManualFeedbackForm",
	component: ManualFeedbackForm,
};
export const Empty = {
	args: {
		draftText: "",
		onDraftTextChange: () => undefined,
		onSubmit: () => undefined,
	},
};
