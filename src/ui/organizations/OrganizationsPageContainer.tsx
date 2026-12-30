import { useCallback, useEffect, useState } from "react";
import type { CurrentUser } from "../currentUser";
import { useEmptyStateFlag } from "../EmptyListLine";
import { LIST_LOAD_FAILED_MESSAGE, requireOkResponse } from "../listLoad";
import type { TenantOption } from "../users/UsersPage";
import { type OrganizationRow, OrganizationsPage } from "./OrganizationsPage";
export function OrganizationsPageContainer({
	currentUser,
}: {
	currentUser: CurrentUser;
}) {
	const [organizations, setOrganizations] = useState<OrganizationRow[]>([]);
	const [tenants, setTenants] = useState<TenantOption[] | undefined>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [loaded, setLoaded] = useState(false);
	const emptyStateEnabled = useEmptyStateFlag();
	const load = useCallback(async () => {
		try {
			const response = requireOkResponse(await fetch("/api/organizations"));
			const body = (await response.json()) as {
				organizations: OrganizationRow[];
			};
			setOrganizations(body.organizations);
			if (currentUser.roleKind === "superUser") {
				const tenantResponse = requireOkResponse(await fetch("/api/tenants"));
				setTenants(
					((await tenantResponse.json()) as { tenants: TenantOption[] })
						.tenants,
				);
			}
			setLoaded(true);
		} catch {
			if (emptyStateEnabled) setErrorMessage(LIST_LOAD_FAILED_MESSAGE);
		}
	}, [currentUser.roleKind, emptyStateEnabled]);
	useEffect(() => {
		void load();
	}, [load]);
	return (
		<OrganizationsPage
			organizations={organizations}
			loaded={loaded}
			onCreateOrganization={async (input) => {
				const response = await fetch("/api/organizations", {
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
