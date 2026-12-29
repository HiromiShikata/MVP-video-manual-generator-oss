import { type FormEvent, useState } from "react";
export function PasswordResetConfirmForm({
	onSubmit,
	isSubmitting,
}: { onSubmit: (newPassword: string) => void; isSubmitting: boolean }) {
	const [newPassword, setNewPassword] = useState("");
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSubmit(newPassword);
	};
	return (
		<main className="mx-auto max-w-sm p-8">
			<h1 className="mb-6 text-xl font-bold">新しいパスワード</h1>
			<form onSubmit={submit}>
				<label
					className="mb-2 block text-sm"
					htmlFor="password-reset-new-password"
				>
					新しいパスワード
				</label>
				<input
					id="password-reset-new-password"
					type="password"
					required
					value={newPassword}
					onChange={(event) => setNewPassword(event.target.value)}
					className="mb-4 h-10 w-full rounded-md border px-3"
				/>
				<button
					disabled={isSubmitting}
					type="submit"
					className="h-10 w-full rounded-md bg-neutral-700 text-white"
				>
					パスワードを更新
				</button>
			</form>
		</main>
	);
}
