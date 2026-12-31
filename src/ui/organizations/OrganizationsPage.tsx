import { type ReactNode, useState } from "react";
import { EmptyListLine, useEmptyStateFlag } from "../EmptyListLine";
import {
	framedTableBodyCellClassName,
	framedTableBodyRowClassName,
	framedTableHeaderCellClassName,
	framedTableHeaderRowClassName,
	framedTableWrapperClassName,
} from "../object-table/framedTableClasses";
import { SingleLineName } from "../object-table/SingleLineName";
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
	headerActions,
	onCreateOrganization,
	bulkUploadEnabled = false,
}: {
	organizations: OrganizationRow[];
	loaded?: boolean;
	tenants?: TenantOption[];
	errorMessage?: string;
	headerActions?: ReactNode;
	bulkUploadEnabled?: boolean;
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
	const addOrganizationButton = (
		<button
			type="button"
			onClick={() => setOpen(true)}
			className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
		>
			組織を追加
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
				<h1 className="text-2xl font-semibold">組織</h1>
				{headerActions === undefined ? (
					addOrganizationButton
				) : (
					<div className="flex flex-wrap items-center gap-3">
						{headerActions}
						{addOrganizationButton}
					</div>
				)}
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
			{showsEmptyState ? null : bulkUploadEnabled ? (
				<div className={framedTableWrapperClassName}>
					<table className="w-full text-left text-sm">
						<thead className={framedTableHeaderRowClassName}>
							<tr>
								<th scope="col" className={framedTableHeaderCellClassName}>
									組織名
								</th>
							</tr>
						</thead>
						<tbody>
							{organizations.map((organization) => (
								<tr
									key={organization.organizationId}
									className={framedTableBodyRowClassName}
								>
									<td className={framedTableBodyCellClassName}>
										<SingleLineName name={organization.organizationName} />
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : (
				<table className="w-full text-left text-sm">
					<thead>
						<tr>
							<th scope="col">組織名</th>
						</tr>
					</thead>
					<tbody>
						{organizations.map((organization) => (
							<tr key={organization.organizationId}>
								<td>
									<SingleLineName name={organization.organizationName} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}
