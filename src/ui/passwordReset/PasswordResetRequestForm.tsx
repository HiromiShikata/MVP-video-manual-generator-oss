import { type FormEvent, useState } from "react";
export function PasswordResetRequestForm({
	onSubmit,
	isSubmitting,
}: { onSubmit: (loginEmail: string) => void; isSubmitting: boolean }) {
	const [loginEmail, setLoginEmail] = useState("");
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSubmit(loginEmail);
	};
	return (
		<main className="mx-auto max-w-sm p-8">
			<h1 className="mb-6 text-xl font-bold">パスワードの再設定</h1>
			<form onSubmit={submit}>
				<label className="mb-2 block text-sm" htmlFor="password-reset-email">
					メールアドレス
				</label>
				<input
					id="password-reset-email"
					type="email"
					required
					value={loginEmail}
					onChange={(event) => setLoginEmail(event.target.value)}
					className="mb-4 h-10 w-full rounded-md border px-3"
				/>
				<button
					disabled={isSubmitting}
					type="submit"
					className="h-10 w-full rounded-md bg-neutral-700 text-white"
				>
					メールを送信
				</button>
			</form>
		</main>
	);
}
