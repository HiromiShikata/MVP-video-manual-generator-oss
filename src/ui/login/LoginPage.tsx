import { useState } from "react";
import { RecoveryCodeList } from "../account/adapter/presentation/RecoveryCodeList";
import { TotpEnrollmentForm } from "../account/adapter/presentation/TotpEnrollmentForm";
import type { CurrentUser } from "../currentUser";
import { LoginForm } from "./LoginForm";
import { TotpCodeForm } from "./TotpCodeForm";
import { useLogin } from "./useLogin";
export function LoginPage({
	onLoggedIn,
}: { onLoggedIn: (user: CurrentUser) => void }) {
	const {
		invalid,
		errorMessage,
		login,
		step,
		setStep,
		submitTotp,
		submitEnrollmentCode,
		completeRecoveryCodes,
		recoveryCodes,
		setRecoveryCodes,
	} = useLogin(onLoggedIn);
	const [enrollmentCode, setEnrollmentCode] = useState("");
	const submit = async (input: { loginEmail: string; password: string }) => {
		await login(input.loginEmail, input.password);
	};
	if (recoveryCodes)
		return (
			<RecoveryCodeList
				recoveryCodes={recoveryCodes}
				onClose={completeRecoveryCodes}
			/>
		);
	if (step?.type === "totpCode")
		return (
			<main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4">
				<TotpCodeForm onSubmit={submitTotp} errorMessage={errorMessage} />
			</main>
		);
	if (step?.type === "totpEnrollment" && !step.secret)
		return (
			<main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4">
				<form
					onSubmit={(event) => {
						event.preventDefault();
						void submitEnrollmentCode(enrollmentCode);
					}}
				>
					<label htmlFor="enrollment-code">登録コード</label>
					<input
						id="enrollment-code"
						value={enrollmentCode}
						onChange={(event) => setEnrollmentCode(event.target.value)}
					/>
					<button type="submit">次へ</button>
					{errorMessage ? <p role="alert">{errorMessage}</p> : null}
				</form>
			</main>
		);
	if (step?.type === "totpEnrollment")
		return (
			<main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4">
				<TotpEnrollmentForm
					secret={step.secret ?? ""}
					otpauthUri={step.otpauthUri ?? ""}
					onSubmit={submitTotp}
					errorMessage={errorMessage}
				/>
			</main>
		);
	return (
		<LoginForm
			invalid={invalid}
			errorMessage={errorMessage}
			onSubmit={submit}
		/>
	);
}
