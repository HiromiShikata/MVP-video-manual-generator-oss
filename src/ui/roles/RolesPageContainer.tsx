import { useCallback, useEffect, useState } from "react";
import { AdministrationPermissionLine } from "../administration/AdministrationPermissionLine";
import { canManageAdministration } from "../administration/canManageAdministration";
import { apiFetch } from "../app/apiFetch";
import type { CurrentUser } from "../currentUser";
import {
	ADMINISTRATION_LOAD_FAILED_MESSAGE,
	requireOkResponse,
} from "../listLoad";
import type { TenantOption } from "../users/UsersPage";
import { type RoleRow, RolesPage } from "./RolesPage";
export function RolesPageContainer({
	currentUser,
	skillMapEnabled = false,
}: {
	currentUser: CurrentUser;
	skillMapEnabled?: boolean;
}) {
	const [roles, setRoles] = useState<RoleRow[]>([]);
	const [tenants, setTenants] = useState<TenantOption[] | undefined>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [loaded, setLoaded] = useState(false);
	const permitted = canManageAdministration(currentUser);
	const load = useCallback(async () => {
		if (!permitted) return;
		try {
			const response = requireOkResponse(await apiFetch("/api/roles"));
			const body = (await response.json()) as { roles: RoleRow[] };
			setRoles(body.roles);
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
	if (!permitted) return <AdministrationPermissionLine />;
	return (
		<RolesPage
			roles={roles}
			skillMapEnabled={skillMapEnabled}
			loaded={loaded}
			onCreateRole={async (input) => {
				const response = await apiFetch("/api/roles", {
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
