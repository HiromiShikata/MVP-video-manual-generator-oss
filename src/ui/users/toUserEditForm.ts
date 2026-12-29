import type { UpdateUserInput } from "./UsersPage";
import type { UserResponseItem } from "./toUserRows";

export const toUserEditForm = (user: UserResponseItem): UpdateUserInput => ({
	userId: user.userId,
	roleIds: user.roleIds,
	userOrganizationPositions: user.userOrganizationPositions,
	userOrganizations: user.userOrganizations ?? [],
});
