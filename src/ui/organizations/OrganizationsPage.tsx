import { useState } from "react";
import { EmptyListLine, useEmptyStateFlag } from "../EmptyListLine";
import type { TenantOption } from "../users/UsersPage";
export type OrganizationRow = {
	organizationId: string;
	organizationName: string;
};
export function OrganizationsPage({
	organizations,
	loaded = true,
	tenants,
	errorMessage,
	onCreateOrganization,
}: {
	organizations: OrganizationRow[];
	loaded?: boolean;
	tenants?: TenantOption[];
	errorMessage?: string;
	onCreateOrganization?: (input: {
		organizationName: string;
		tenantId?: string;
	}) => void;
}) {
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [tenantId, setTenantId] = useState("");
	const emptyStateEnabled = useEmptyStateFlag();
	const showsEmptyState =
		emptyStateEnabled && loaded && organizations.length === 0;
	return (
		<section>
			{errorMessage ? <div role="alert">{errorMessage}</div> : null}
			<div className="mb-6 flex items-center justify-between">
				<h1 className="text-2xl font-semibold">組織</h1>
				<button
					type="button"
					onClick={() => setOpen(true)}
					className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
				>
					組織を追加
				</button>
			</div>
			{open ? (
				<form
					className="mb-6 flex gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						onCreateOrganization?.({
							organizationName: name,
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
						組織名
						<input
							aria-label="組織名"
							value={name}
							onChange={(event) => setName(event.target.value)}
							className="ml-2 rounded border p-2"
						/>
					</label>
					<button type="submit">保存</button>
				</form>
			) : null}
			{showsEmptyState ? <EmptyListLine objectName="組織" /> : null}
			{showsEmptyState ? null : (
				<table className="w-full text-left text-sm">
					<thead>
						<tr>
							<th scope="col">組織名</th>
						</tr>
					</thead>
					<tbody>
						{organizations.map((organization) => (
							<tr key={organization.organizationId}>
								<td>{organization.organizationName}</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}
