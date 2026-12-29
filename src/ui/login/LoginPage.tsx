import { PASSWORD_RESET_FEATURE_FLAG } from "../../featureFlags";
import type { CurrentUser } from "../currentUser";
import { LoginForm } from "./LoginForm";
import { useLogin } from "./useLogin";
export function LoginPage({
	onLoggedIn,
	enabledFeatureFlags = [],
}: {
	onLoggedIn?: (user: CurrentUser) => void;
	enabledFeatureFlags?: readonly string[];
}) {
	const { invalid, login } = useLogin(onLoggedIn ?? (() => undefined));
	const submit = async (input: { loginEmail: string; password: string }) => {
		await login(input.loginEmail, input.password);
	};
	return (
		<>
			<LoginForm invalid={invalid} onSubmit={submit} />
			{enabledFeatureFlags.includes(PASSWORD_RESET_FEATURE_FLAG) ? (
				<a href="/password-reset">パスワードを忘れた場合</a>
			) : null}
		</>
	);
}
