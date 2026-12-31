import { type ReactNode, useState } from "react";
import { EmptyListLine, useEmptyStateFlag } from "../EmptyListLine";
import { SingleLineName } from "../object-table/SingleLineName";
import { UserEditDialog } from "./UserEditDialog";
export type UserRow = {
	userId?: string;
	displayName: string;
	loginEmail: string;
	organizationNames: string[];
	positionNames: string[];
	roleName: string;
	todayUsageCount: number;
	accountStatus: "active" | "stopped";
	roleIds?: string[];
	userOrganizationPositions?: { organizationId: string; positionId: string }[];
	userOrganizations?: { organizationId: string }[];
};
export type OrganizationOption = {
	organizationId: string;
	organizationName: string;
};
export type PositionOption = { positionId: string; positionName: string };
export type RoleOption = { roleId: string; roleName: string };
export type TenantOption = { tenantId: string; tenantName: string };
export type CreateUserInput = {
	displayName: string;
	loginEmail: string;
	password: string;
	organizationId: string;
	positionId: string;
	roleId: string;
	tenantId?: string;
};
export type UpdateUserInput = {
	userId: string;
	accountStatus: "active" | "stopped";
	roleIds: string[];
	userOrganizationPositions: { organizationId: string; positionId: string }[];
	userOrganizations: { organizationId: string }[];
};
export function UsersPage({
	users,
	loaded = true,
	organizations = [],
	positions = [],
	roles = [],
	tenants,
	onCreateUser,
	errorMessage,
	headerActions,
	userEditEnabled = false,
	canEditUsers = false,
	onUpdateUser,
}: {
	users: UserRow[];
	loaded?: boolean;
	organizations?: OrganizationOption[];
	positions?: PositionOption[];
	roles?: RoleOption[];
	tenants?: TenantOption[];
	onCreateUser?: (input: CreateUserInput) => void;
	errorMessage?: string;
	headerActions?: ReactNode;
	userEditEnabled?: boolean;
	canEditUsers?: boolean;
	onUpdateUser?: (input: UpdateUserInput) => Promise<string | undefined>;
}) {
	const [formOpen, setFormOpen] = useState(false);
	const [nameError, setNameError] = useState(false);
	const [form, setForm] = useState<CreateUserInput>({
		displayName: "",
		loginEmail: "",
		password: "",
		organizationId: "",
		positionId: "",
		roleId: "",
		...(tenants === undefined ? {} : { tenantId: "" }),
	});
	const [editingUserId, setEditingUserId] = useState<string>();
	const emptyStateEnabled = useEmptyStateFlag();
	const showsEmptyState = emptyStateEnabled && loaded && users.length === 0;
	const editingUser = users.find(
		(user): user is UserRow & { userId: string } =>
			user.userId !== undefined && user.userId === editingUserId,
	);
	const userColumns = [
		"名前",
		"メールアドレス",
		"組織",
		"役職",
		"ロール",
		"今日の利用",
		"状態",
	];
	const update = (field: keyof CreateUserInput, value: string) =>
		setForm((current) => ({ ...current, [field]: value }));
	const addUserButton = (
		<button
			type="button"
			className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
			onClick={() => setFormOpen(true)}
		>
			<span aria-hidden="true">＋ </span>ユーザーを追加
		</button>
	);
	return (
		<section>
			{errorMessage ? <div role="alert">{errorMessage}</div> : null}
			<div
				className={
					headerActions === undefined
						? "mb-6 flex items-center justify-between"
						: "mb-6 flex flex-wrap items-center justify-between gap-3"
				}
			>
				<h1 className="text-2xl font-semibold">ユーザー</h1>
				{headerActions === undefined ? (
					addUserButton
				) : (
					<div className="flex flex-wrap items-center gap-3">
						{headerActions}
						{addUserButton}
					</div>
				)}
			</div>
			{formOpen ? (
				<form
					className="mb-6 grid max-w-2xl gap-3 rounded-lg border border-neutral-200 bg-white p-4"
					onSubmit={(event) => {
						event.preventDefault();
						if (form.displayName.trim() === "") {
							setNameError(true);
							return;
						}
						setNameError(false);
						onCreateUser?.(form);
					}}
				>
					{tenants !== undefined ? (
						<label>
							テナント
							<select
								aria-label="テナント"
								value={form.tenantId ?? ""}
								onChange={(event) => update("tenantId", event.target.value)}
								className="block w-full rounded border p-2"
							>
								<option value="">選択</option>
								{tenants.map((option) => (
									<option key={option.tenantId} value={option.tenantId}>
										{option.tenantName}
									</option>
								))}
							</select>
						</label>
					) : null}
					<label>
						名前
						<input
							aria-label="名前"
							value={form.displayName}
							onChange={(event) => update("displayName", event.target.value)}
							className="block w-full rounded border p-2"
						/>
					</label>
					{nameError ? (
						<span className="text-sm text-red-700">名前は必須です</span>
					) : null}
					<label>
						メールアドレス
						<input
							aria-label="メールアドレス"
							type="email"
							value={form.loginEmail}
							onChange={(event) => update("loginEmail", event.target.value)}
							className="block w-full rounded border p-2"
						/>
					</label>
					<label>
						パスワード
						<input
							aria-label="パスワード"
							type="password"
							value={form.password}
							onChange={(event) => update("password", event.target.value)}
							className="block w-full rounded border p-2"
						/>
					</label>
					<label>
						組織
						<select
							aria-label="組織"
							value={form.organizationId}
							onChange={(event) => update("organizationId", event.target.value)}
							className="block w-full rounded border p-2"
						>
							<option value="">選択</option>
							{organizations.map((option) => (
								<option
									key={option.organizationId}
									value={option.organizationId}
								>
									{option.organizationName}
								</option>
							))}
						</select>
					</label>
					<label>
						役職
						<select
							aria-label="役職"
							value={form.positionId}
							onChange={(event) => update("positionId", event.target.value)}
							className="block w-full rounded border p-2"
						>
							<option value="">選択</option>
							{positions.map((option) => (
								<option key={option.positionId} value={option.positionId}>
									{option.positionName}
								</option>
							))}
						</select>
					</label>
					<label>
						ロール
						<select
							aria-label="ロール"
							value={form.roleId}
							onChange={(event) => update("roleId", event.target.value)}
							className="block w-full rounded border p-2"
						>
							<option value="">選択</option>
							{roles.map((option) => (
								<option key={option.roleId} value={option.roleId}>
									{option.roleName}
								</option>
							))}
						</select>
					</label>
					<button
						type="submit"
						className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
					>
						保存
					</button>
				</form>
			) : null}
			{showsEmptyState ? <EmptyListLine objectName="ユーザー" /> : null}
			{showsEmptyState ? null : (
				<div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
					<table className="block w-full text-left text-sm md:table">
						<thead className="!hidden border-b border-neutral-200 bg-neutral-50 md:!table-header-group">
							<tr>
								{userColumns.map((header) => (
									<th
										key={header}
										scope="col"
										className="whitespace-nowrap px-4 py-3 font-medium"
									>
										{header}
									</th>
								))}
								{userEditEnabled && canEditUsers ? (
									<th scope="col">
										<span className="sr-only">操作</span>
									</th>
								) : null}
							</tr>
						</thead>
						<tbody className="block md:table-row-group">
							{users.map((user) => (
								<tr
									key={user.userId ?? user.loginEmail}
									className="block border-b border-neutral-100 md:table-row"
								>
									<td
										data-label="名前"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-4 md:before:hidden font-medium"
									>
										<SingleLineName name={user.displayName} />
									</td>
									<td
										data-label="メールアドレス"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-4 md:before:hidden"
									>
										{user.loginEmail}
									</td>
									<td
										data-label="組織"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-4 md:before:hidden"
									>
										<span className="whitespace-normal">
											{user.organizationNames.map((name) => (
												<span
													key={name}
													className="mr-1 whitespace-nowrap rounded-full bg-neutral-100 px-2 py-1 text-xs"
												>
													{name}
												</span>
											))}
										</span>
									</td>
									<td
										data-label="役職"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-4 md:before:hidden"
									>
										<span className="whitespace-normal">
											{user.positionNames.map((name) => (
												<span
													key={name}
													className="mr-1 whitespace-nowrap rounded-full bg-neutral-100 px-2 py-1 text-xs"
												>
													{name}
												</span>
											))}
										</span>
									</td>
									<td
										data-label="ロール"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-4 md:before:hidden"
									>
										{user.roleName}
									</td>
									<td
										data-label="今日の利用"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-4 md:before:hidden"
									>
										{user.todayUsageCount} / 10
									</td>
									<td
										data-label="状態"
										className="flex justify-between gap-4 px-4 py-2 before:shrink-0 before:font-normal before:text-neutral-500 before:content-[attr(data-label)] md:table-cell md:px-4 md:py-4 md:before:hidden"
									>
										<span className="whitespace-nowrap rounded-full border border-neutral-300 px-2 py-1 text-xs">
											{user.accountStatus === "active"
												? "有効"
												: userEditEnabled
													? "停止中"
													: "停止"}
										</span>
									</td>
									{userEditEnabled &&
									canEditUsers &&
									user.userId !== undefined ? (
										<td className="px-4 py-2 md:table-cell">
											<button
												type="button"
												className="whitespace-nowrap rounded border border-neutral-300 px-3 py-1 text-sm text-neutral-800"
												onClick={() => setEditingUserId(user.userId)}
											>
												編集
											</button>
										</td>
									) : null}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
			{editingUser !== undefined ? (
				<UserEditDialog
					key={editingUser.userId}
					user={editingUser}
					organizations={organizations}
					positions={positions}
					roles={roles}
					onSave={async (input) => {
						const message = await onUpdateUser?.(input);
						if (message === undefined) setEditingUserId(undefined);
						return message;
					}}
					onClose={() => setEditingUserId(undefined)}
				/>
			) : null}
		</section>
	);
}
