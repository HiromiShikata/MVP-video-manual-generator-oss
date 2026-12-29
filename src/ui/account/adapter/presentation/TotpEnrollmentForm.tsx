import { type FormEvent, useState } from "react";
import { renderSVG } from "uqr";
export function TotpEnrollmentForm({
	secret,
	otpauthUri,
	onSubmit,
	errorMessage,
}: {
	secret: string;
	otpauthUri: string;
	onSubmit: (code: string) => void;
	errorMessage: string | null;
}) {
	const [code, setCode] = useState("");
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSubmit(code);
	};
	const qr = `data:image/svg+xml,${encodeURIComponent(renderSVG(otpauthUri))}`;
	return (
		<form onSubmit={submit} className="space-y-4">
			<img
				role="img"
				aria-label="認証アプリ用QRコード"
				src={qr}
				alt=""
				className="h-40 w-40 border"
			/>
			<p>
				手動設定キー: <strong>{secret}</strong>
			</p>
			<label className="block text-sm" htmlFor="enrollment-code">
				6桁のコード
			</label>
			<input
				id="enrollment-code"
				value={code}
				onChange={(event) => setCode(event.target.value)}
				className="h-10 rounded-md border border-neutral-300 px-3"
				required
			/>
			{errorMessage ? <p role="alert">{errorMessage}</p> : null}
			<button
				type="submit"
				className="rounded-md bg-neutral-700 px-4 py-2 text-white"
			>
				確認
			</button>
		</form>
	);
}
