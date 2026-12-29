import { useState } from "react";
import { PasswordResetConfirmForm } from "./PasswordResetConfirmForm";
import { usePasswordReset } from "./usePasswordReset";

type ConfirmStatus = "idle" | "submitting" | "reset" | "error";

export function PasswordResetConfirmPage() {
	const passwordReset = usePasswordReset();
	const [status, setStatus] = useState<ConfirmStatus>("idle");
	const token = new URLSearchParams(window.location.search).get("token") ?? "";
	return (
		<>
			<PasswordResetConfirmForm
				isSubmitting={status === "submitting"}
				onSubmit={(newPassword) => {
					setStatus("submitting");
					void passwordReset
						.confirmPasswordReset(token, newPassword)
						.then((result) =>
							setStatus(result.kind === "reset" ? "reset" : "error"),
						)
						.catch(() => setStatus("error"));
				}}
			/>
			{status === "reset" ? (
				<output>
					パスワードを変更しました。新しいパスワードでログインしてください。
				</output>
			) : null}
			{status === "error" ? (
				<p role="alert">
					リンクが無効か期限切れです。パスワードの再設定をもう一度依頼してください。
				</p>
			) : null}
		</>
	);
}
