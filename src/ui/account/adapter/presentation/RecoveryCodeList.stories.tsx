import { RecoveryCodeList } from "./RecoveryCodeList";

export default {
	title: "Account/RecoveryCodeList",
	component: RecoveryCodeList,
};

export const Default = {
	args: {
		onClose: () => undefined,
		recoveryCodes: ["abcde-fghij", "klmno-pqrst", "uvwxy-zabcd"],
	},
};
