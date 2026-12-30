import { type FormEvent, useState } from "react";
import { CURRENT_PRODUCT_NAME } from "../brand/brand";

type LoginFormInput = { loginEmail: string; password: string };

export function LoginForm({
	invalid,
	onSubmit,
	productName = CURRENT_PRODUCT_NAME,
}: {
	invalid: boolean;
	onSubmit: (input: LoginFormInput) => void;
	productName?: string;
}) {
	const [loginEmail, setLoginEmail] = useState("");
	const [password, setPassword] = useState("");
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSubmit({ loginEmail, password });
	};
	return (
		<main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4">
			<form
				onSubmit={submit}
				className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-8 shadow-sm"
			>
				<h1 className="mb-8 flex items-center gap-3 text-xl font-bold">
					<span aria-hidden="true">▣</span>
					{productName}
				</h1>
				<label className="mb-2 block text-sm" htmlFor="login-email">
					メールアドレス
				</label>
				<input
					id="login-email"
					type="email"
					value={loginEmail}
					onChange={(event) => setLoginEmail(event.target.value)}
					className="mb-4 h-10 w-full rounded-md border border-neutral-300 px-3"
					required
				/>
				<label className="mb-2 block text-sm" htmlFor="login-password">
					パスワード
				</label>
				<input
					id="login-password"
					type="password"
					value={password}
					onChange={(event) => setPassword(event.target.value)}
					className="mb-5 h-10 w-full rounded-md border border-neutral-300 px-3"
					required
				/>
				{invalid ? (
					<p role="alert" className="mb-4 text-sm text-neutral-700">
						メールアドレスかパスワードが正しくありません
					</p>
				) : null}
				<button
					type="submit"
					className="h-10 w-full rounded-md bg-login-action text-sm font-medium text-white"
				>
					ログイン
				</button>
			</form>
		</main>
	);
}
