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
export type PositionRow = {
	positionId: string;
	positionName: string;
	positionRank: number;
};
export function PositionsPage({
	positions,
	loaded = true,
	tenants,
	errorMessage,
	headerActions,
	onCreatePosition,
	bulkUploadEnabled = false,
}: {
	positions: PositionRow[];
	loaded?: boolean;
	tenants?: TenantOption[];
	errorMessage?: string;
	headerActions?: ReactNode;
	bulkUploadEnabled?: boolean;
	onCreatePosition?: (input: {
		positionName: string;
		positionRank: number;
		tenantId?: string;
	}) => void;
}) {
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [rank, setRank] = useState("");
	const [tenantId, setTenantId] = useState("");
	const emptyStateEnabled = useEmptyStateFlag();
	const showsEmptyState = emptyStateEnabled && loaded && positions.length === 0;
	const addPositionButton = (
		<button
			type="button"
			onClick={() => setOpen(true)}
			className="rounded-md bg-neutral-800 px-4 py-2 text-sm text-white"
		>
			役職を追加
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
				<h1 className="text-2xl font-semibold">役職</h1>
				{headerActions === undefined ? (
					addPositionButton
				) : (
					<div className="flex flex-wrap items-center gap-3">
						{headerActions}
						{addPositionButton}
					</div>
				)}
			</div>
			{open ? (
				<form
					className="mb-6 flex gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						onCreatePosition?.({
							positionName: name,
							positionRank: Number(rank),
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
						役職名
						<input
							aria-label="役職名"
							value={name}
							onChange={(event) => setName(event.target.value)}
							className="ml-2 rounded border p-2"
						/>
					</label>
					<label>
						順位
						<input
							aria-label="順位"
							type="number"
							value={rank}
							onChange={(event) => setRank(event.target.value)}
							className="ml-2 rounded border p-2"
						/>
					</label>
					<button type="submit">保存</button>
				</form>
			) : null}
			{showsEmptyState ? <EmptyListLine objectName="役職" /> : null}
			{showsEmptyState ? null : bulkUploadEnabled ? (
				<div className={framedTableWrapperClassName}>
					<table className="w-full text-left text-sm">
						<thead className={framedTableHeaderRowClassName}>
							<tr>
								<th scope="col" className={framedTableHeaderCellClassName}>
									役職名
								</th>
								<th scope="col" className={framedTableHeaderCellClassName}>
									順位
								</th>
							</tr>
						</thead>
						<tbody>
							{positions.map((position) => (
								<tr
									key={position.positionId}
									className={framedTableBodyRowClassName}
								>
									<td className={framedTableBodyCellClassName}>
										<SingleLineName name={position.positionName ?? ""} />
									</td>
									<td className={framedTableBodyCellClassName}>
										{position.positionRank}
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
							<th scope="col">役職名</th>
							<th scope="col">順位</th>
						</tr>
					</thead>
					<tbody>
						{positions.map((position) => (
							<tr key={position.positionId}>
								<td>
									<SingleLineName name={position.positionName ?? ""} />
								</td>
								<td>{position.positionRank}</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}
