import type { UserRow } from "./UsersPage";
import {
	type ToUserRowsInput,
	type UserResponseItem,
	toUserRows,
} from "./toUserRows";

export type ApiUser = {
	displayName: string;
	loginEmail: string;
	organizationNames?: string[];
	positionNames?: string[];
	roleName?: string;
	todayUsageCount?: number;
	accountStatus: "active" | "stopped";
};
export type UsersResponse = ToUserRowsInput;

export const mapUsersToRows = (users: ApiUser[]): UserRow[] => {
	const userResponseItems: UserResponseItem[] = users.map(
		(user, userIndex) => ({
			userId: String(userIndex),
			displayName: user.displayName,
			loginEmail: user.loginEmail,
			accountStatus: user.accountStatus,
			roleIds: user.roleName ? [user.roleName] : [],
			userOrganizationPositions: [
				...(user.organizationNames ?? []).map((_, index) => ({
					organizationId: String(index),
					positionId: String(index),
				})),
			],
		}),
	);
	return toUserRows({
		users: userResponseItems,
		organizations: users.flatMap((user) =>
			(user.organizationNames ?? []).map((organizationName, index) => ({
				organizationId: String(index),
				organizationName,
			})),
		),
		positions: users.flatMap((user) =>
			(user.positionNames ?? []).map((positionName, index) => ({
				positionId: String(index),
				positionName,
				positionRank: index,
			})),
		),
		roles: users.flatMap((user) =>
			user.roleName ? [{ roleId: user.roleName, roleName: user.roleName }] : [],
		),
		todayUsageCounts: users.flatMap((user, userIndex) =>
			typeof user.todayUsageCount === "number"
				? [
						{
							userId: String(userIndex),
							countedOperationCount: user.todayUsageCount,
						},
					]
				: [],
		),
	});
};

export const useUsers = (input: ToUserRowsInput): UserRow[] =>
	toUserRows(input);
