import { PasswordResetRequestForm } from "./PasswordResetRequestForm";
import { usePasswordReset } from "./usePasswordReset";
export function PasswordResetRequestPage() {
	const passwordReset = usePasswordReset();
	return (
		<PasswordResetRequestForm
			isSubmitting={false}
			onSubmit={(loginEmail) => {
				void passwordReset.requestPasswordReset(loginEmail);
			}}
		/>
	);
}
