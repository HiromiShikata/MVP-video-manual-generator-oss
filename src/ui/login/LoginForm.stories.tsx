import { LoginForm } from "./LoginForm";

export default { title: "Login/LoginForm", component: LoginForm };

export const Default = {
	args: { invalid: false, errorMessage: null, onSubmit: () => undefined },
};

export const Invalid = {
	args: { invalid: true, errorMessage: null, onSubmit: () => undefined },
};
