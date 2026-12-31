import { useEffect, useState } from "react";
export type SettingsErrorCode = string | null;
const settingsErrorMessageByCode: Record<string, string> = {
	invalidDisplayName: "1〜50字で入力",
	invalidNewPassword: "8字以上で入力",
	currentPasswordMismatch: "現在のパスワードが違います",
	invalidTenantName: "1〜100字で入力",
	forbidden: "権限がありません",
	unknown: "保存できませんでした",
};

const getSettingsErrorMessage = (errorCode: string) =>
	settingsErrorMessageByCode[errorCode] ?? settingsErrorMessageByCode.unknown;

export function SettingsPage({
	displayName,
	tenantName,
	displayNameErrorCode,
	passwordErrorCode,
	tenantNameErrorCode,
	onSaveDisplayName,
	onSavePassword,
	onSaveTenantName,
	onSignOut,
	signOutErrorMessage,
}: {
	displayName: string;
	tenantName: string | null;
	displayNameErrorCode: SettingsErrorCode;
	passwordErrorCode: SettingsErrorCode;
	tenantNameErrorCode: SettingsErrorCode;
	onSaveDisplayName: (displayName: string) => void;
	onSavePassword: (input: {
		currentPassword: string;
		newPassword: string;
	}) => void;
	onSaveTenantName: (tenantName: string) => void;
	onSignOut: () => void;
	signOutErrorMessage?: string;
}) {
	const [name, setName] = useState(displayName);
	const [tenant, setTenant] = useState(tenantName ?? "");
	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	useEffect(() => {
		setName(displayName);
	}, [displayName]);
	useEffect(() => {
		setTenant(tenantName ?? "");
	}, [tenantName]);
	return (
		<section className="max-w-2xl">
			<h1 className="mb-6 text-2xl font-semibold">設定</h1>
			<div className="grid gap-6">
				<form
					className="grid gap-3 rounded-lg border border-neutral-200 bg-white p-4"
					onSubmit={(event) => {
						event.preventDefault();
						onSaveDisplayName(name);
					}}
				>
					<h2 className="text-lg font-semibold">表示名</h2>
					<label>
						表示名
						<input
							aria-label="表示名"
							value={name}
							onChange={(event) => setName(event.target.value)}
							className="block w-full rounded border p-2"
						/>
					</label>
					{displayNameErrorCode ? (
						<span>{getSettingsErrorMessage(displayNameErrorCode)}</span>
					) : null}
					<button
						type="submit"
						className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
					>
						保存
					</button>
				</form>
				<form
					className="grid gap-3 rounded-lg border border-neutral-200 bg-white p-4"
					onSubmit={(event) => {
						event.preventDefault();
						onSavePassword({ currentPassword, newPassword });
					}}
				>
					<h2 className="text-lg font-semibold">パスワード</h2>
					<label>
						現在のパスワード
						<input
							aria-label="現在のパスワード"
							type="password"
							value={currentPassword}
							onChange={(event) => setCurrentPassword(event.target.value)}
							className="block w-full rounded border p-2"
						/>
					</label>
					<label>
						新しいパスワード
						<input
							aria-label="新しいパスワード"
							type="password"
							value={newPassword}
							onChange={(event) => setNewPassword(event.target.value)}
							className="block w-full rounded border p-2"
						/>
					</label>
					{passwordErrorCode ? (
						<span>{getSettingsErrorMessage(passwordErrorCode)}</span>
					) : null}
					<button
						type="submit"
						className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
					>
						変更
					</button>
				</form>
				{tenantName !== null ? (
					<form
						className="grid gap-3 rounded-lg border border-neutral-200 bg-white p-4"
						onSubmit={(event) => {
							event.preventDefault();
							onSaveTenantName(tenant);
						}}
					>
						<h2 className="text-lg font-semibold">会社名</h2>
						<label>
							会社名
							<input
								aria-label="会社名"
								value={tenant}
								onChange={(event) => setTenant(event.target.value)}
								className="block w-full rounded border p-2"
							/>
						</label>
						{tenantNameErrorCode ? (
							<span>{getSettingsErrorMessage(tenantNameErrorCode)}</span>
						) : null}
						<button
							type="submit"
							className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
						>
							保存
						</button>
					</form>
				) : null}
				<div className="flex justify-end">
					<button
						type="button"
						onClick={onSignOut}
						className="rounded-md border border-neutral-300 px-4 py-2 text-sm text-neutral-950"
					>
						ログアウト
					</button>
					{signOutErrorMessage ? (
						<p role="alert" className="text-sm text-red-700">
							{signOutErrorMessage}
						</p>
					) : null}
				</div>
			</div>
		</section>
	);
}
