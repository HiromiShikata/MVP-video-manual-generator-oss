import type { UserResponseItem } from "./toUserRows";
import type { UpdateUserInput } from "./UsersPage";

export const toUserEditForm = (user: UserResponseItem): UpdateUserInput => ({
	userId: user.userId,
	roleIds: user.roleIds,
	userOrganizationPositions: user.userOrganizationPositions,
	userOrganizations: user.userOrganizations ?? [],
});
