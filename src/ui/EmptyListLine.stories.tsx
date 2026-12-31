import { EmptyListLine, withEmptyStateFlagOn } from "./EmptyListLine";

export default {
	title: "Common/EmptyListLine",
	component: EmptyListLine,
	decorators: [withEmptyStateFlagOn],
};

export const Requests = {
	args: { objectName: "依頼" },
};
