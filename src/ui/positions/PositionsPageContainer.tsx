import { useCallback, useEffect, useState } from "react";
import { positionCsvColumns } from "../../application/bulkImport/positionCsv";
import { AdministrationPermissionLine } from "../administration/AdministrationPermissionLine";
import { canManageAdministration } from "../administration/canManageAdministration";
import { apiFetch } from "../app/apiFetch";
import { BulkUploadPanel } from "../bulk-upload/BulkUploadPanel";
import { bulkDisplayColumns } from "../bulk-upload/bulkDisplayColumns";
import { canManageBulkUpload } from "../bulk-upload/canManageBulkUpload";
import type { CurrentUser } from "../currentUser";
import {
	ADMINISTRATION_LOAD_FAILED_MESSAGE,
	requireOkResponse,
} from "../listLoad";
import type { TenantOption } from "../users/UsersPage";
import { sendBulkImport } from "../users/UsersPageContainer";
import { type PositionRow, PositionsPage } from "./PositionsPage";
export function PositionsPageContainer({
	currentUser,
	bulkUploadEnabled = false,
}: {
	currentUser: CurrentUser;
	bulkUploadEnabled?: boolean;
}) {
	const [positions, setPositions] = useState<PositionRow[]>([]);
	const [tenants, setTenants] = useState<TenantOption[] | undefined>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [loaded, setLoaded] = useState(false);
	const permitted = canManageAdministration(currentUser);
	const load = useCallback(async () => {
		if (!permitted) return;
		try {
			const response = requireOkResponse(await apiFetch("/api/positions"));
			const body = (await response.json()) as {
				positions: Array<{
					positionId?: string;
					positionRank: number;
					positionName?: string;
				}>;
			};
			setPositions(
				body.positions
					.filter(
						(
							position,
						): position is {
							positionId: string;
							positionRank: number;
							positionName?: string;
						} => typeof position.positionId === "string",
					)
					.map((position) => ({
						positionId: position.positionId,
						positionRank: position.positionRank,
						positionName:
							position.positionName ?? String(position.positionRank),
					})),
			);
			if (currentUser.roleKind === "superUser") {
				const tenantResponse = requireOkResponse(
					await apiFetch("/api/tenants"),
				);
				setTenants(
					((await tenantResponse.json()) as { tenants: TenantOption[] })
						.tenants,
				);
			}
			setLoaded(true);
		} catch {
			setErrorMessage(ADMINISTRATION_LOAD_FAILED_MESSAGE);
		}
	}, [currentUser.roleKind, permitted]);
	useEffect(() => {
		void load();
	}, [load]);
	const importTenantId =
		currentUser.roleKind === "superUser" ? currentUser.tenantId : undefined;
	if (!permitted) return <AdministrationPermissionLine />;
	return (
		<PositionsPage
			headerActions={
				bulkUploadEnabled && canManageBulkUpload(currentUser) ? (
					<BulkUploadPanel
						resource="positions"
						displayColumns={bulkDisplayColumns.positions}
						columns={positionCsvColumns}
						onValidate={(csvText) =>
							sendBulkImport(
								"/api/positions/import",
								csvText,
								false,
								importTenantId,
							)
						}
						onRegister={(csvText) =>
							sendBulkImport(
								"/api/positions/import",
								csvText,
								true,
								importTenantId,
							)
						}
						onRegistered={() => void load()}
					/>
				) : undefined
			}
			positions={positions}
			bulkUploadEnabled={bulkUploadEnabled}
			loaded={loaded}
			onCreatePosition={async (input) => {
				const response = await apiFetch("/api/positions", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(input),
				});
				if (!response.ok) {
					const body = (await response.json()) as { message?: string };
					setErrorMessage(
						body.message ??
							"作成できませんでした。入力内容を確認してください。",
					);
					return;
				}
				setErrorMessage(undefined);
				await load();
			}}
			tenants={tenants}
			errorMessage={errorMessage}
		/>
	);
}
