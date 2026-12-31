import type { UserResponseItem } from "./toUserRows";
import type { UpdateUserInput } from "./UsersPage";

export const toUserEditForm = (user: UserResponseItem): UpdateUserInput => ({
	userId: user.userId,
	accountStatus: user.accountStatus,
	roleIds: user.roleIds,
	userOrganizationPositions: user.userOrganizationPositions,
	userOrganizations: user.userOrganizations ?? [],
});
