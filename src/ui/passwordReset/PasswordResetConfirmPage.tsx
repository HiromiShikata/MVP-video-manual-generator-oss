import { PasswordResetConfirmForm } from "./PasswordResetConfirmForm";
import { usePasswordReset } from "./usePasswordReset";
export function PasswordResetConfirmPage() {
	const passwordReset = usePasswordReset();
	const token = new URLSearchParams(window.location.search).get("token") ?? "";
	return (
		<PasswordResetConfirmForm
			isSubmitting={false}
			onSubmit={(newPassword) => {
				void passwordReset.confirmPasswordReset(token, newPassword);
			}}
		/>
	);
}
