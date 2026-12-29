import { useState } from "react";
import { PasswordResetRequestForm } from "./PasswordResetRequestForm";
import { usePasswordReset } from "./usePasswordReset";

type RequestStatus = "idle" | "submitting" | "accepted" | "error";

export function PasswordResetRequestPage() {
	const passwordReset = usePasswordReset();
	const [status, setStatus] = useState<RequestStatus>("idle");
	return (
		<>
			<PasswordResetRequestForm
				isSubmitting={status === "submitting"}
				onSubmit={(loginEmail) => {
					setStatus("submitting");
					void passwordReset
						.requestPasswordReset(loginEmail)
						.then((result) =>
							setStatus(result.kind === "accepted" ? "accepted" : "error"),
						)
						.catch(() => setStatus("error"));
				}}
			/>
			{status === "accepted" ? (
				<output>
					このメールアドレスが登録されていれば、パスワード再設定のメールを送信しました。
				</output>
			) : null}
			{status === "error" ? (
				<p role="alert">
					再設定のメールを送信できませんでした。時間をおいてもう一度お試しください。
				</p>
			) : null}
		</>
	);
}
