import { useCallback, useEffect, useState } from "react";
import { organizationCsvColumns } from "../../application/bulkImport/organizationCsv";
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
import { type OrganizationRow, OrganizationsPage } from "./OrganizationsPage";
export function OrganizationsPageContainer({
	currentUser,
	bulkUploadEnabled = false,
}: {
	currentUser: CurrentUser;
	bulkUploadEnabled?: boolean;
}) {
	const [organizations, setOrganizations] = useState<OrganizationRow[]>([]);
	const [tenants, setTenants] = useState<TenantOption[] | undefined>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [loaded, setLoaded] = useState(false);
	const permitted = canManageAdministration(currentUser);
	const load = useCallback(async () => {
		if (!permitted) return;
		try {
			const response = requireOkResponse(await apiFetch("/api/organizations"));
			const body = (await response.json()) as {
				organizations: OrganizationRow[];
			};
			setOrganizations(body.organizations);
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
		<OrganizationsPage
			headerActions={
				bulkUploadEnabled && canManageBulkUpload(currentUser) ? (
					<BulkUploadPanel
						resource="organizations"
						displayColumns={bulkDisplayColumns.organizations}
						columns={organizationCsvColumns}
						onValidate={(csvText) =>
							sendBulkImport(
								"/api/organizations/import",
								csvText,
								false,
								importTenantId,
							)
						}
						onRegister={(csvText) =>
							sendBulkImport(
								"/api/organizations/import",
								csvText,
								true,
								importTenantId,
							)
						}
						onRegistered={() => void load()}
					/>
				) : undefined
			}
			organizations={organizations}
			bulkUploadEnabled={bulkUploadEnabled}
			loaded={loaded}
			onCreateOrganization={async (input) => {
				const response = await apiFetch("/api/organizations", {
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
