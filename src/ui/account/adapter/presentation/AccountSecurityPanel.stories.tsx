import { AccountSecurityPanel } from "./AccountSecurityPanel";

export default {
	title: "Account/AccountSecurityPanel",
	component: AccountSecurityPanel,
};

const noop = () => undefined;

export const NotEnrolled = {
	args: {
		status: { enrolled: false },
		enrollment: null,
		recoveryCodes: null,
		errorMessage: null,
		onStart: noop,
		onConfirm: noop,
		onDisable: noop,
		onCloseRecoveryCodes: noop,
	},
};

export const Enrolled = {
	args: {
		status: { enrolled: true },
		enrollment: null,
		recoveryCodes: null,
		errorMessage: null,
		onStart: noop,
		onConfirm: noop,
		onDisable: noop,
		onCloseRecoveryCodes: noop,
	},
};

export const Enrolling = {
	args: {
		status: { enrolled: false },
		enrollment: {
			secret: "EXAMPLEONLYSECRET",
			otpauthUri:
				"otpauth://totp/Example:story-user?secret=EXAMPLEONLYSECRET&issuer=Example",
		},
		recoveryCodes: null,
		errorMessage: null,
		onStart: noop,
		onConfirm: noop,
		onDisable: noop,
		onCloseRecoveryCodes: noop,
	},
};
