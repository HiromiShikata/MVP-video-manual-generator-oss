import { userCsvColumns } from "../../application/bulkImport/userCsv";
import { BulkUploadPanel } from "../bulk-upload/BulkUploadPanel";
import { bulkDisplayColumns } from "../bulk-upload/bulkDisplayColumns";
import { withEmptyStateFlagOn } from "../EmptyListLine";
import { UsersPage } from "./UsersPage";

export default {
	title: "Pages/UsersPage",
	component: UsersPage,
	decorators: [withEmptyStateFlagOn],
};

export const Default = {
	args: {
		users: [
			{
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
			{
				displayName: "Story 利用者 B",
				loginEmail: "story-user-b@example.com",
				organizationNames: [],
				positionNames: [],
				roleName: "Story 閲覧者",
				todayUsageCount: 0,
				accountStatus: "stopped" as const,
			},
		],
		organizations: [
			{
				organizationId: "story-organization-a",
				organizationName: "Story 組織 A",
			},
			{
				organizationId: "story-organization-b",
				organizationName: "Story 組織 B",
			},
		],
		positions: [{ positionId: "story-position", positionName: "Story 担当" }],
		roles: [{ roleId: "story-role-admin", roleName: "Story 管理者" }],
		userEditEnabled: true,
		canEditUsers: true,
		onUpdateUser: async () => undefined,
	},
};

const unusedBulkReply = async () => ({ status: 200, body: {} });

export const WithCsvButton = {
	args: {
		...Default.args,
		headerActions: (
			<BulkUploadPanel
				resource="users"
				columns={userCsvColumns}
				displayColumns={bulkDisplayColumns.users}
				onValidate={unusedBulkReply}
				onRegister={unusedBulkReply}
				onRegistered={() => undefined}
			/>
		),
	},
};

export const Empty = {
	args: {
		users: [],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
