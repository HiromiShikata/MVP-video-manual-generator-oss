import { useCallback, useEffect, useState } from "react";
import type { SecurityUser } from "../presentation/SettingsPanel";
export const useSettingsSecurity = () => {
	const [required, setRequired] = useState(false);
	const [users, setUsers] = useState<SecurityUser[]>([]);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [initialLoadFinished, setInitialLoadFinished] = useState(false);
	const load = useCallback(async () => {
		try {
			const response = await fetch("/api/tenant/security");
			if (!response.ok) {
				const value = (await response.json()) as { error?: string };
				if (value.error === "ownerTotpNotEnrolled")
					throw new Error("ownerTotpNotEnrolled");
				throw new Error("request");
			}
			const value = (await response.json()) as {
				totpRequired: boolean;
				unenrolledUsers: SecurityUser[];
			};
			setRequired(value.totpRequired);
			setUsers((current) =>
				(value.unenrolledUsers ?? []).map((user) => ({
					...user,
					enrollmentCode: current.find(
						(existing) => existing.userId === user.userId,
					)?.enrollmentCode,
				})),
			);
		} catch {
			setErrorMessage(
				"設定を取得できませんでした。時間をおいて再度お試しください",
			);
		} finally {
			setInitialLoadFinished(true);
		}
	}, []);
	useEffect(() => {
		void load();
	}, [load]);
	const change = async (value: boolean) => {
		const previousValue = required;
		setRequired(value);
		try {
			const response = await fetch("/api/tenant/security", {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ totpRequired: value }),
			});
			if (!response.ok) {
				const responseBody = (await response.json()) as { error?: string };
				throw new Error(responseBody.error ?? "request");
			}
			setErrorMessage(null);
			await load();
		} catch (error) {
			setRequired(previousValue);
			setErrorMessage(
				error instanceof Error && error.message === "ownerTotpNotEnrolled"
					? "先にアカウント画面で二要素認証を設定してください"
					: "設定を保存できませんでした",
			);
		}
	};
	const issue = async (userId: string) => {
		try {
			const response = await fetch("/api/tenant/security/enrollment-codes", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ userId }),
			});
			if (!response.ok) {
				setErrorMessage("登録コードを発行できませんでした");
				return;
			}
			const value = (await response.json()) as { enrollmentCode: string };
			setUsers((current) =>
				current.map((user) =>
					user.userId === userId
						? { ...user, enrollmentCode: value.enrollmentCode }
						: user,
				),
			);
		} catch {
			setErrorMessage("登録コードを発行できませんでした");
		}
	};
	return {
		required,
		users,
		errorMessage,
		change,
		issue,
		enabled: initialLoadFinished,
	};
};
