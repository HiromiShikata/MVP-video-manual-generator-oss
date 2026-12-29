import { TotpCodeForm } from "./TotpCodeForm";

export default { title: "Login/TotpCodeForm", component: TotpCodeForm };

export const Default = {
	args: { errorMessage: null, onSubmit: () => undefined },
};
