import { useCallback, useEffect, useState } from "react";
import type { CurrentUser } from "../currentUser";
import { useEmptyStateFlag } from "../EmptyListLine";
import { LIST_LOAD_FAILED_MESSAGE, requireOkResponseWhen } from "../listLoad";
import { toUserRows, type UserResponseItem } from "./toUserRows";
import {
	type CreateUserInput,
	type OrganizationOption,
	type PositionOption,
	type RoleOption,
	type TenantOption,
	UsersPage,
} from "./UsersPage";
export function UsersPageContainer({
	currentUser,
}: {
	currentUser: CurrentUser;
}) {
	const [users, setUsers] = useState<ReturnType<typeof toUserRows>>([]);
	const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
	const [positions, setPositions] = useState<PositionOption[]>([]);
	const [roles, setRoles] = useState<RoleOption[]>([]);
	const [tenants, setTenants] = useState<TenantOption[] | undefined>(undefined);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [loaded, setLoaded] = useState(false);
	const emptyStateEnabled = useEmptyStateFlag();
	const load = useCallback(async () => {
		const checkResponse = requireOkResponseWhen(emptyStateEnabled);
		try {
			const [
				userResponse,
				organizationResponse,
				positionResponse,
				roleResponse,
			] = await Promise.all([
				fetch("/api/users").then(checkResponse),
				fetch("/api/organizations").then(checkResponse),
				fetch("/api/positions").then(checkResponse),
				fetch("/api/roles").then(checkResponse),
			]);
			if (currentUser.roleKind === "superUser") {
				const tenantResponse = checkResponse(await fetch("/api/tenants"));
				const tenantBody = (await tenantResponse.json()) as {
					tenants: TenantOption[];
				};
				setTenants(tenantBody.tenants);
			}
			const userBody = (await userResponse.json()) as {
				users: UserResponseItem[];
				todayUsageCounts?: {
					userId: string;
					countedOperationCount: number;
				}[];
			};
			const organizationBody = (await organizationResponse.json()) as {
				organizations: OrganizationOption[];
			};
			const positionBody = (await positionResponse.json()) as {
				positions: Array<{
					positionId?: string;
					positionRank: number;
					positionName?: string;
				}>;
			};
			const roleBody = (await roleResponse.json()) as { roles: RoleOption[] };
			setOrganizations(organizationBody.organizations);
			setPositions(
				positionBody.positions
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
						positionName:
							position.positionName ?? String(position.positionRank),
					})),
			);
			setRoles(
				roleBody.roles.filter(
					(role): role is RoleOption => typeof role.roleId === "string",
				),
			);
			setUsers(
				toUserRows({
					users: userBody.users,
					organizations: organizationBody.organizations,
					positions: positionBody.positions.filter(
						(
							position,
						): position is {
							positionId: string;
							positionRank: number;
							positionName: string;
						} =>
							typeof position.positionId === "string" &&
							typeof position.positionName === "string",
					),
					roles: roleBody.roles.filter(
						(role): role is RoleOption => typeof role.roleId === "string",
					),
					todayUsageCounts: userBody.todayUsageCounts ?? [],
				}),
			);
			setLoaded(true);
		} catch (error) {
			if (!emptyStateEnabled) throw error;
			setErrorMessage(LIST_LOAD_FAILED_MESSAGE);
		}
	}, [currentUser.roleKind, emptyStateEnabled]);
	useEffect(() => {
		void load();
	}, [load]);
	const create = async (input: CreateUserInput) => {
		const response = await fetch("/api/users", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				tenantId: input.tenantId ?? currentUser.tenantId ?? "",
				displayName: input.displayName,
				loginEmail: input.loginEmail,
				password: input.password,
				roleIds: [input.roleId],
				userOrganizationPositions: [
					{
						organizationId: input.organizationId,
						positionId: input.positionId,
					},
				],
			}),
		});
		if (!response.ok) {
			const body = (await response.json()) as { message?: string };
			setErrorMessage(
				body.message ?? "作成できませんでした。入力内容を確認してください。",
			);
			return;
		}
		setErrorMessage(undefined);
		await load();
	};
	return (
		<UsersPage
			users={users}
			loaded={loaded}
			organizations={organizations}
			positions={positions}
			roles={roles}
			onCreateUser={create}
			tenants={tenants}
			errorMessage={errorMessage}
		/>
	);
}
