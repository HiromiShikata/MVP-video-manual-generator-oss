import { ManualPageHeading } from "./ManualPageHeading";

export default {
	title: "Manual/ManualPageHeading",
	component: ManualPageHeading,
};

export const Default = {
	args: { hasNoManuals: false },
};

export const NoManuals = {
	args: { hasNoManuals: true },
};
