import { useState } from "react";
import { EmptyListLine, useEmptyStateFlag } from "../EmptyListLine";
import { SingleLineName } from "../object-table/SingleLineName";
import type { TenantOption } from "../users/UsersPage";
export type PermissionCode =
	| "shareKnowledge"
	| "registerUser"
	| "viewAcrossOrganizations"
	| "manageProficiency"
	| "exportProficiency";
export type RoleRow = {
	roleId: string;
	roleName: string;
	roleKind: "superUser" | "tenantAdministrator" | "tenantDefined";
	permissionCodes: PermissionCode[];
};
const permissions: [string, PermissionCode][] = [
	["知識を共有する", "shareKnowledge"],
	["ユーザーを登録する", "registerUser"],
	["組織を横断して見る", "viewAcrossOrganizations"],
];

const skillMapPermissions: [string, PermissionCode][] = [
	["習熟度の管理", "manageProficiency"],
	["習熟度の出力", "exportProficiency"],
];
export function RolesPage({
	roles,
	loaded = true,
	tenants,
	errorMessage,
	onCreateRole,
	skillMapEnabled = false,
}: {
	skillMapEnabled?: boolean;
	roles: RoleRow[];
	loaded?: boolean;
	tenants?: TenantOption[];
	errorMessage?: string;
	onCreateRole?: (input: {
		roleName: string;
		permissionCodes: PermissionCode[];
		tenantId?: string;
	}) => void;
}) {
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [checked, setChecked] = useState<PermissionCode[]>([]);
	const visiblePermissions = skillMapEnabled
		? [...permissions, ...skillMapPermissions]
		: permissions;
	const [tenantId, setTenantId] = useState("");
	const emptyStateEnabled = useEmptyStateFlag();
	const showsEmptyState = emptyStateEnabled && loaded && roles.length === 0;
	return (
		<section>
			{errorMessage ? <div role="alert">{errorMessage}</div> : null}
			<div className="mb-6 flex items-center justify-between">
				<h1 className="text-2xl font-semibold">ロール</h1>
				<button
					type="button"
					onClick={() => setOpen(true)}
					className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
				>
					ロールを追加
				</button>
			</div>
			{open ? (
				<form
					className="mb-6 grid gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						onCreateRole?.({
							roleName: name,
							permissionCodes: checked,
							...(tenants === undefined ? {} : { tenantId }),
						});
					}}
				>
					{tenants !== undefined ? (
						<label>
							テナント
							<select
								aria-label="テナント"
								value={tenantId}
								onChange={(event) => setTenantId(event.target.value)}
							>
								<option value="">選択</option>
								{tenants.map((tenant) => (
									<option key={tenant.tenantId} value={tenant.tenantId}>
										{tenant.tenantName}
									</option>
								))}
							</select>
						</label>
					) : null}
					<label>
						ロール名
						<input
							aria-label="ロール名"
							value={name}
							onChange={(event) => setName(event.target.value)}
							className="ml-2 rounded border p-2"
						/>
					</label>
					{visiblePermissions.map(([label, code]) => (
						<label key={code}>
							<input
								type="checkbox"
								aria-label={label}
								checked={checked.includes(code)}
								onChange={(event) =>
									setChecked((current) =>
										event.target.checked
											? [...current, code]
											: current.filter((value) => value !== code),
									)
								}
							/>{" "}
							{label}
						</label>
					))}
					<button type="submit">保存</button>
				</form>
			) : null}
			{showsEmptyState ? <EmptyListLine objectName="ロール" /> : null}
			{showsEmptyState ? null : (
				<table
					className={
						skillMapEnabled
							? "w-full border border-neutral-300 text-left text-sm"
							: "w-full text-left text-sm"
					}
				>
					<thead
						className={
							skillMapEnabled ? "bg-neutral-100 text-neutral-600" : undefined
						}
					>
						<tr>
							<th
								className={
									skillMapEnabled ? "px-4 py-3 font-normal" : undefined
								}
								scope="col"
							>
								ロール名
							</th>
							<th
								className={
									skillMapEnabled ? "px-4 py-3 font-normal" : undefined
								}
								scope="col"
							>
								権限
							</th>
						</tr>
					</thead>
					<tbody>
						{roles.map((role) => (
							<tr
								className={
									skillMapEnabled ? "border-t border-neutral-200" : undefined
								}
								key={role.roleId}
							>
								<td className={skillMapEnabled ? "px-4 py-3" : undefined}>
									<SingleLineName name={role.roleName} />
								</td>
								<td className={skillMapEnabled ? "px-4 py-3" : undefined}>
									{skillMapEnabled ? (
										<div className="flex flex-wrap gap-2">
											{visiblePermissions.map(([label, code]) =>
												role.permissionCodes.includes(code) ? (
													<span
														className="whitespace-nowrap rounded border border-neutral-300 px-2 py-1"
														key={code}
													>
														{label}
													</span>
												) : null,
											)}
										</div>
									) : (
										visiblePermissions.map(([label, code]) =>
											role.permissionCodes.includes(code) ? (
												<span className="mr-2" key={code}>
													{label}
												</span>
											) : null,
										)
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}
