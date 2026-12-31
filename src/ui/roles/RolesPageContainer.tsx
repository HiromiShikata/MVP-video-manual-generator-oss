import { useCallback, useEffect, useState } from "react";
import type { CurrentUser } from "../currentUser";
import { useEmptyStateFlag } from "../EmptyListLine";
import { LIST_LOAD_FAILED_MESSAGE, requireOkResponseWhen } from "../listLoad";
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
	const emptyStateEnabled = useEmptyStateFlag();
	const load = useCallback(async () => {
		const checkResponse = requireOkResponseWhen(emptyStateEnabled);
		try {
			const response = checkResponse(await fetch("/api/roles"));
			const body = (await response.json()) as { roles: RoleRow[] };
			setRoles(body.roles);
			if (currentUser.roleKind === "superUser") {
				const tenantResponse = checkResponse(await fetch("/api/tenants"));
				setTenants(
					((await tenantResponse.json()) as { tenants: TenantOption[] })
						.tenants,
				);
			}
			setLoaded(true);
		} catch (error) {
			if (!emptyStateEnabled) throw error;
			setErrorMessage(LIST_LOAD_FAILED_MESSAGE);
		}
	}, [currentUser.roleKind, emptyStateEnabled]);
	useEffect(() => {
		void load();
	}, [load]);
	return (
		<RolesPage
			roles={roles}
			skillMapEnabled={skillMapEnabled}
			loaded={loaded}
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
	);
}
