import { useCallback, useEffect, useState } from "react";
export type AccountSecurityStatus = { enrolled: boolean };
export const useAccountSecurity = () => {
	const [status, setStatus] = useState<AccountSecurityStatus | null>(null);
	const [enrollment, setEnrollment] = useState<{
		secret: string;
		otpauthUri: string;
	} | null>(null);
	const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
	const [error, setError] = useState<string | null>(null);
	const load = useCallback(async () => {
		try {
			const response = await fetch("/api/me/totp");
			if (!response.ok) throw new Error("request");
			setStatus((await response.json()) as AccountSecurityStatus);
		} catch {
			setError("二要素認証の状態を取得できませんでした");
		}
	}, []);
	useEffect(() => {
		void load();
	}, [load]);
	const request = async (url: string, init?: RequestInit) => {
		try {
			return await fetch(url, init);
		} catch {
			setError("通信に失敗しました。時間をおいて再度お試しください");
			return null;
		}
	};
	const start = async () => {
		const response = await request("/api/me/totp/enrollment", {
			method: "POST",
		});
		if (response?.ok) setEnrollment(await response.json());
		else if (response) setError("認証コードが正しくありません");
	};
	const confirm = async (code: string) => {
		const response = await request("/api/me/totp", {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ code }),
		});
		if (response?.ok) {
			setEnrollment(null);
			setRecoveryCodes(
				((await response.json()) as { recoveryCodes: string[] }).recoveryCodes,
			);
			await load();
		} else if (response) setError("認証コードが正しくありません");
	};
	const disable = async (code: string) => {
		const response = await request("/api/me/totp", {
			method: "DELETE",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ code }),
		});
		if (response?.ok) await load();
		else if (response) {
			const value = (await response.json()) as { error?: string };
			setError(
				value.error === "totpRequiredByTenant"
					? "テナントの設定で二要素認証が必須のため無効にできません"
					: value.error === "tooManyTotpAttempts"
						? "試行回数が多すぎます。時間をおいて再度お試しください"
						: "認証コードが正しくありません",
			);
		}
	};
	return {
		status,
		enrollment,
		recoveryCodes,
		error,
		setRecoveryCodes,
		start,
		confirm,
		disable,
	};
};
