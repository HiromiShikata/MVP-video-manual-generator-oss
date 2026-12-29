import { useState } from "react";
import type { CurrentUser } from "../currentUser";

export const useLogin = (onLoggedIn: (user: CurrentUser) => void) => {
	const [invalid, setInvalid] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [step, setStep] = useState<{
		type: "totpCode" | "totpEnrollment";
		challengeToken: string;
		secret?: string;
		otpauthUri?: string;
	} | null>(null);
	const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
	const completeRecoveryCodes = async () => {
		const response = await fetch("/api/me");
		onLoggedIn(((await response.json()) as { user: CurrentUser }).user);
	};
	const submitTotp = async (code: string) => {
		if (!step) return;
		const response = await fetch("/api/sessions/totp", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ challengeToken: step.challengeToken, code }),
		});
		if (!response.ok) {
			if (response.status === 429)
				setErrorMessage("試行回数が多すぎます。時間をおいて再度お試しください");
			else if (
				((await response.json().catch(() => null)) as { error?: string } | null)
					?.error === "loginChallengeExpired"
			) {
				setErrorMessage(
					"ログインの有効期限が切れました。パスワードを再入力してください",
				);
				setStep(null);
			} else setErrorMessage("認証コードが正しくありません");
			return;
		}
		const result = (await response.json()) as { recoveryCodes?: string[] };
		if (result.recoveryCodes) setRecoveryCodes(result.recoveryCodes);
		else await completeRecoveryCodes();
	};
	const submitEnrollmentCode = async (code: string) => {
		if (!step) return;
		const response = await fetch("/api/sessions/totp/enrollment", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				challengeToken: step.challengeToken,
				enrollmentCode: code,
			}),
		});
		if (!response.ok) {
			setErrorMessage(
				response.status === 429
					? "試行回数が多すぎます。時間をおいて再度お試しください"
					: "登録コードが正しくありません",
			);
			return;
		}
		const result = (await response.json()) as {
			secret: string;
			otpauthUri: string;
		};
		setStep({ ...step, secret: result.secret, otpauthUri: result.otpauthUri });
	};
	const login = async (loginEmail: string, password: string) => {
		setInvalid(false);
		setErrorMessage(null);
		let response: Response;
		try {
			response = await fetch("/api/sessions", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ loginEmail, password }),
			});
		} catch {
			setErrorMessage("通信に失敗しました。時間をおいて再度お試しください");
			return;
		}
		if (!response.ok) {
			setInvalid(true);
			setErrorMessage(
				response.status === 429
					? "試行回数が多すぎます。時間をおいて再度お試しください"
					: "メールアドレスかパスワードが正しくありません",
			);
			return;
		}
		const body = (await response.json()) as {
			user?: CurrentUser;
			step?: "totpCode" | "totpEnrollment";
			challengeToken?: string;
			secret?: string;
			otpauthUri?: string;
		};
		if (body.user) onLoggedIn(body.user);
		else if (body.step && body.challengeToken)
			setStep({
				type: body.step,
				challengeToken: body.challengeToken,
				secret: body.secret,
				otpauthUri: body.otpauthUri,
			});
	};
	return {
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
	};
};
