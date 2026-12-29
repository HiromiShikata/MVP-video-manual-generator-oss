import type { CurrentUser } from "../currentUser";
import { LoginForm } from "./LoginForm";
import { useLogin } from "./useLogin";
export function LoginPage({
	onLoggedIn,
	productName,
}: {
	onLoggedIn: (user: CurrentUser) => void;
	productName?: string;
}) {
	const { invalid, login } = useLogin(onLoggedIn);
	const submit = async (input: { loginEmail: string; password: string }) => {
		await login(input.loginEmail, input.password);
	};
	return (
		<LoginForm invalid={invalid} onSubmit={submit} productName={productName} />
	);
}
