import { UserEditDialog } from "./UserEditDialog";

const organizations = [
	{ organizationId: "story-organization-a", organizationName: "Story 組織 A" },
	{ organizationId: "story-organization-b", organizationName: "Story 組織 B" },
];

export default {
	title: "Pages/UsersPage/UserEditDialog",
	component: UserEditDialog,
};

export const Default = {
	args: {
		user: {
			userId: "story-user-with-organizations",
			displayName: "Story 利用者",
			loginEmail: "story-user@example.com",
			organizationNames: ["Story 組織 A"],
			positionNames: ["Story 担当"],
			roleName: "Story 管理者",
			todayUsageCount: 2,
			accountStatus: "active" as const,
			roleIds: ["story-role-admin"],
			userOrganizationPositions: [
				{
					organizationId: "story-organization-a",
					positionId: "story-position",
				},
			],
			userOrganizations: [{ organizationId: "story-organization-a" }],
		},
		organizations,
		positions: [{ positionId: "story-position", positionName: "Story 担当" }],
		roles: [{ roleId: "story-role-admin", roleName: "Story 管理者" }],
		onSave: async () => undefined,
		onClose: () => undefined,
	},
};

export const Stopped = {
	args: {
		...Default.args,
		user: {
			...Default.args.user,
			userId: "story-stopped-user",
			displayName: "Story 停止中の利用者",
			accountStatus: "stopped" as const,
		},
	},
};
