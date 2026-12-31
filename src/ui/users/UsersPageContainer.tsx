import { useCallback, useEffect, useState } from "react";
import { userCsvColumns } from "../../application/bulkImport/userCsv";
import { AdministrationPermissionLine } from "../administration/AdministrationPermissionLine";
import { canManageAdministration } from "../administration/canManageAdministration";
import { apiFetch } from "../app/apiFetch";
import {
	type BulkImportReply,
	type BulkImportResponse,
	BulkUploadPanel,
} from "../bulk-upload/BulkUploadPanel";
import { bulkDisplayColumns } from "../bulk-upload/bulkDisplayColumns";
import { canManageBulkUpload } from "../bulk-upload/canManageBulkUpload";
import type { CurrentUser } from "../currentUser";
import {
	ADMINISTRATION_LOAD_FAILED_MESSAGE,
	requireOkResponse,
} from "../listLoad";
import { toUserEditForm } from "./toUserEditForm";
import { toUserRows, type UserResponseItem } from "./toUserRows";
import {
	type CreateUserInput,
	type OrganizationOption,
	type PositionOption,
	type RoleOption,
	type TenantOption,
	type UpdateUserInput,
	UsersPage,
} from "./UsersPage";
export const sendBulkImport = async (
	endpoint: string,
	csvText: string,
	commit: boolean,
	tenantId?: string,
): Promise<BulkImportReply> => {
	const response = await apiFetch(endpoint, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ csvText, commit, tenantId }),
	});
	const body = (await response.json().catch(() => ({}))) as BulkImportResponse;
	return { status: response.status, body };
};
const userUpdateRefusalMessages: Record<string, string> = {
	cannotStopSelf: "自分自身は停止できません",
	cannotStopLastActiveOwner: "利用中の最後の Owner は停止できません",
};

export function UsersPageContainer({
	currentUser,
	userEditEnabled = false,
	bulkUploadEnabled = false,
}: {
	currentUser: CurrentUser;
	userEditEnabled?: boolean;
	bulkUploadEnabled?: boolean;
}) {
	const [users, setUsers] = useState<ReturnType<typeof toUserRows>>([]);
	const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
	const [positions, setPositions] = useState<PositionOption[]>([]);
	const [roles, setRoles] = useState<RoleOption[]>([]);
	const [tenants, setTenants] = useState<TenantOption[] | undefined>(undefined);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [loaded, setLoaded] = useState(false);
	const permitted = canManageAdministration(currentUser);
	const canEditUsers =
		currentUser.roleKind === "tenantAdministrator" ||
		currentUser.permissionCodes.includes("registerUser");
	const load = useCallback(async () => {
		if (!permitted) return;
		try {
			const [
				userResponse,
				organizationResponse,
				positionResponse,
				roleResponse,
			] = await Promise.all([
				apiFetch("/api/users").then(requireOkResponse),
				apiFetch("/api/organizations").then(requireOkResponse),
				apiFetch("/api/positions").then(requireOkResponse),
				apiFetch("/api/roles").then(requireOkResponse),
			]);
			if (currentUser.roleKind === "superUser") {
				const tenantResponse = requireOkResponse(
					await apiFetch("/api/tenants"),
				);
				const tenantBody = (await tenantResponse.json()) as {
					tenants: TenantOption[];
				};
				setTenants(tenantBody.tenants);
			}
			const userBody = (await userResponse.json()) as {
				users: Array<
					Omit<
						UserResponseItem,
						"roleIds" | "userOrganizationPositions" | "userOrganizations"
					> & {
						roleIds?: string[];
						userOrganizationPositions?: {
							organizationId: string;
							positionId: string;
						}[];
						userOrganizations?: { organizationId: string }[];
					}
				>;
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
			const users: UserResponseItem[] = userBody.users.map((user) => ({
				...user,
				roleIds: user.roleIds ?? [],
				userOrganizationPositions: user.userOrganizationPositions ?? [],
				userOrganizations: user.userOrganizations ?? [],
			}));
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
			const userRows = toUserRows({
				users,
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
			});
			const userEditFormsByLoginEmail = new Map(
				users.map((user) => [user.loginEmail, toUserEditForm(user)]),
			);
			setUsers(
				userRows.map((userRow) => ({
					...userRow,
					...userEditFormsByLoginEmail.get(userRow.loginEmail),
				})),
			);
			setLoaded(true);
		} catch {
			setErrorMessage(ADMINISTRATION_LOAD_FAILED_MESSAGE);
		}
	}, [currentUser.roleKind, permitted]);
	useEffect(() => {
		void load();
	}, [load]);
	const create = async (input: CreateUserInput) => {
		const response = await apiFetch("/api/users", {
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
	const update = async (
		input: UpdateUserInput,
	): Promise<string | undefined> => {
		const response = await apiFetch(`/api/users/${input.userId}`, {
			method: "PATCH",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				accountStatus: input.accountStatus,
				roleIds: input.roleIds,
				userOrganizationPositions: input.userOrganizationPositions,
				userOrganizations: input.userOrganizations,
			}),
		});
		if (!response.ok) {
			const body = (await response.json()) as {
				error?: string;
				message?: string;
			};
			return (
				(body.error === undefined
					? undefined
					: userUpdateRefusalMessages[body.error]) ??
				body.message ??
				"保存できませんでした"
			);
		}
		await load();
		return undefined;
	};
	const importTenantId =
		currentUser.roleKind === "superUser" ? currentUser.tenantId : undefined;
	if (!permitted) return <AdministrationPermissionLine />;
	return (
		<UsersPage
			headerActions={
				bulkUploadEnabled && canManageBulkUpload(currentUser) ? (
					<BulkUploadPanel
						resource="users"
						displayColumns={bulkDisplayColumns.users}
						columns={userCsvColumns}
						onValidate={(csvText) =>
							sendBulkImport(
								"/api/users/import",
								csvText,
								false,
								importTenantId,
							)
						}
						onRegister={(csvText) =>
							sendBulkImport("/api/users/import", csvText, true, importTenantId)
						}
						onRegistered={() => void load()}
					/>
				) : undefined
			}
			users={users}
			loaded={loaded}
			organizations={organizations}
			positions={positions}
			roles={roles}
			onCreateUser={create}
			tenants={tenants}
			errorMessage={errorMessage}
			userEditEnabled={userEditEnabled}
			canEditUsers={canEditUsers}
			onUpdateUser={update}
		/>
	);
}
