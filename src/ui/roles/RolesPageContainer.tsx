import { useCallback, useEffect, useState } from "react";
import { TENANT_CONTRACT_FEATURE_FLAG } from "../../featureFlags";
import type { CurrentUser } from "../currentUser";
import { TenantExportButton } from "../tenant/adapter/presentation/TenantExportButton";
import type { TenantOption } from "../users/UsersPage";
import { type RoleRow, RolesPage } from "./RolesPage";
export function RolesPageContainer({
	currentUser,
	enabledFeatureFlags,
}: {
	currentUser: CurrentUser;
	enabledFeatureFlags: readonly string[];
}) {
	const [roles, setRoles] = useState<RoleRow[]>([]);
	const [tenants, setTenants] = useState<TenantOption[] | undefined>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const load = useCallback(async () => {
		const response = await fetch("/api/roles");
		const body = (await response.json()) as { roles: RoleRow[] };
		setRoles(body.roles);
		if (currentUser.roleKind === "superUser") {
			const tenantResponse = await fetch("/api/tenants");
			setTenants(
				((await tenantResponse.json()) as { tenants: TenantOption[] }).tenants,
			);
		}
	}, [currentUser.roleKind]);
	useEffect(() => {
		void load();
	}, [load]);
	return (
		<>
			<TenantExportButton
				showExport={
					currentUser.roleKind === "tenantAdministrator" &&
					enabledFeatureFlags.includes(TENANT_CONTRACT_FEATURE_FLAG)
				}
				onExport={() => {
					window.location.assign("/api/tenant/export");
				}}
			/>
			<RolesPage
				roles={roles}
				onCreateRole={async (input) => {
					const response = await fetch("/api/roles", {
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
		</>
	);
}
