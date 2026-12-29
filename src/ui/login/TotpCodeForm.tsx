import { type FormEvent, useState } from "react";
export function TotpCodeForm({
	onSubmit,
	errorMessage,
}: { onSubmit: (code: string) => void; errorMessage: string | null }) {
	const [code, setCode] = useState("");
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSubmit(code);
	};
	return (
		<form
			onSubmit={submit}
			className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-8 shadow-sm"
		>
			<label className="mb-2 block text-sm" htmlFor="totp-code">
				認証コードまたはリカバリーコード
			</label>
			<input
				id="totp-code"
				value={code}
				onChange={(event) => setCode(event.target.value)}
				className="mb-5 h-10 w-full rounded-md border border-neutral-300 px-3"
				required
			/>
			{errorMessage ? (
				<p role="alert" className="mb-4 text-sm">
					{errorMessage}
				</p>
			) : null}
			<button
				type="submit"
				className="h-10 w-full rounded-md bg-neutral-700 text-sm font-medium text-white"
			>
				ログイン
			</button>
		</form>
	);
}
