import type { UserRow } from "./UsersPage";

export type UserResponseItem = {
	userId: string;
	displayName: string;
	loginEmail: string;
	accountStatus: "active" | "stopped";
	roleIds: string[];
	userOrganizationPositions: {
		organizationId: string;
		positionId: string;
	}[];
	userOrganizations?: { organizationId: string }[];
};

export type ToUserRowsInput = {
	users: UserResponseItem[];
	organizations: {
		organizationId: string;
		organizationName: string;
	}[];
	positions: {
		positionId: string;
		positionName: string;
		positionRank: number;
	}[];
	roles: { roleId: string; roleName: string }[];
	todayUsageCounts: { userId: string; countedOperationCount: number }[];
};

export const toUserRows = (input: ToUserRowsInput): UserRow[] =>
	input.users.map((user) => ({
		displayName: user.displayName,
		loginEmail: user.loginEmail,
		organizationNames: user.userOrganizationPositions
			.map(
				(assignment) =>
					input.organizations.find(
						(organization) =>
							organization.organizationId === assignment.organizationId,
					)?.organizationName,
			)
			.filter((name): name is string => name !== undefined),
		positionNames: user.userOrganizationPositions
			.map(
				(assignment) =>
					input.positions.find(
						(position) => position.positionId === assignment.positionId,
					)?.positionName,
			)
			.filter((name): name is string => name !== undefined),
		roleName:
			input.roles.find((role) => user.roleIds.includes(role.roleId))
				?.roleName ?? "",
		todayUsageCount:
			input.todayUsageCounts.find((count) => count.userId === user.userId)
				?.countedOperationCount ?? 0,
		accountStatus: user.accountStatus,
	}));
