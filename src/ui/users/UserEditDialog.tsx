import { useState } from "react";
import { ModalDialog } from "../modal-dialog/ModalDialog";
import type {
	OrganizationOption,
	PositionOption,
	RoleOption,
	UpdateUserInput,
	UserRow,
} from "./UsersPage";

export function UserEditDialog({
	user,
	organizations,
	positions,
	roles,
	onSave,
	onClose,
}: {
	user: UserRow & { userId: string };
	organizations: OrganizationOption[];
	positions: PositionOption[];
	roles: RoleOption[];
	onSave: (input: UpdateUserInput) => Promise<string | undefined>;
	onClose: () => void;
}) {
	const [draft, setDraft] = useState<UpdateUserInput>(() => ({
		userId: user.userId,
		accountStatus: user.accountStatus,
		roleIds: user.roleIds ?? [],
		userOrganizationPositions: user.userOrganizationPositions ?? [],
		userOrganizations: user.userOrganizations ?? [],
	}));
	const [errorMessage, setErrorMessage] = useState<string>();
	const [saving, setSaving] = useState(false);
	const affiliation = draft.userOrganizationPositions[0];

	const save = async () => {
		setSaving(true);
		const message = await onSave(draft);
		setSaving(false);
		setErrorMessage(message);
	};

	return (
		<ModalDialog
			open
			title={user.displayName}
			subtitle={user.loginEmail}
			onClose={onClose}
			footer={
				<>
					<button
						type="button"
						className="rounded border border-neutral-300 px-4 py-2 text-sm text-neutral-800"
						onClick={onClose}
					>
						キャンセル
					</button>
					<button
						type="button"
						disabled={saving}
						className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white disabled:opacity-50"
						onClick={() => void save()}
					>
						保存
					</button>
				</>
			}
		>
			{errorMessage ? (
				<div role="alert" className="mb-4 text-sm text-red-700">
					{errorMessage}
				</div>
			) : null}
			<div className="grid gap-4">
				<label className="grid gap-1 text-sm">
					状態
					<select
						aria-label="状態"
						value={draft.accountStatus}
						onChange={(event) =>
							setDraft((current) => ({
								...current,
								accountStatus: event.target
									.value as UpdateUserInput["accountStatus"],
							}))
						}
						className="rounded border border-neutral-300 bg-white p-2"
					>
						<option value="active">有効</option>
						<option value="stopped">停止中</option>
					</select>
				</label>
				<label className="grid gap-1 text-sm">
					ロール
					<select
						aria-label="ロール"
						value={draft.roleIds[0] ?? ""}
						onChange={(event) =>
							setDraft((current) => ({
								...current,
								roleIds: event.target.value === "" ? [] : [event.target.value],
							}))
						}
						className="rounded border border-neutral-300 bg-white p-2"
					>
						<option value="">選択</option>
						{roles.map((option) => (
							<option key={option.roleId} value={option.roleId}>
								{option.roleName}
							</option>
						))}
					</select>
				</label>
				<label className="grid gap-1 text-sm">
					組織
					<select
						aria-label="組織"
						value={affiliation?.organizationId ?? ""}
						onChange={(event) =>
							setDraft((current) => ({
								...current,
								userOrganizationPositions: [
									{
										organizationId: event.target.value,
										positionId: affiliation?.positionId ?? "",
									},
								],
							}))
						}
						className="rounded border border-neutral-300 bg-white p-2"
					>
						<option value="">選択</option>
						{organizations.map((option) => (
							<option key={option.organizationId} value={option.organizationId}>
								{option.organizationName}
							</option>
						))}
					</select>
				</label>
				<label className="grid gap-1 text-sm">
					役職
					<select
						aria-label="役職"
						value={affiliation?.positionId ?? ""}
						onChange={(event) =>
							setDraft((current) => ({
								...current,
								userOrganizationPositions: [
									{
										organizationId: affiliation?.organizationId ?? "",
										positionId: event.target.value,
									},
								],
							}))
						}
						className="rounded border border-neutral-300 bg-white p-2"
					>
						<option value="">選択</option>
						{positions.map((option) => (
							<option key={option.positionId} value={option.positionId}>
								{option.positionName}
							</option>
						))}
					</select>
				</label>
				<fieldset className="grid gap-1 text-sm">
					<legend className="mb-1">閲覧できる組織</legend>
					<div className="overflow-hidden rounded-md border border-neutral-200">
						{organizations.map((option) => {
							const checked = draft.userOrganizations.some(
								(organization) =>
									organization.organizationId === option.organizationId,
							);
							return (
								<label
									key={option.organizationId}
									className="flex h-10 items-center gap-2 border-b border-neutral-100 px-3 last:border-b-0"
								>
									<input
										type="checkbox"
										checked={checked}
										onChange={(event) =>
											setDraft((current) => ({
												...current,
												userOrganizations: event.target.checked
													? [
															...current.userOrganizations,
															{ organizationId: option.organizationId },
														]
													: current.userOrganizations.filter(
															(organization) =>
																organization.organizationId !==
																option.organizationId,
														),
											}))
										}
									/>
									{option.organizationName}
								</label>
							);
						})}
					</div>
				</fieldset>
			</div>
		</ModalDialog>
	);
}
