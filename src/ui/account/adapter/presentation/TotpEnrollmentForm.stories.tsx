import { TotpEnrollmentForm } from "./TotpEnrollmentForm";

export default {
	title: "Account/TotpEnrollmentForm",
	component: TotpEnrollmentForm,
};

export const Default = {
	args: {
		errorMessage: null,
		onSubmit: () => undefined,
		otpauthUri: "otpauth://totp/MVP:owner@example.com?secret=JBSWY3DPEHPK3PXP",
		secret: "JBSWY3DPEHPK3PXP",
	},
};
