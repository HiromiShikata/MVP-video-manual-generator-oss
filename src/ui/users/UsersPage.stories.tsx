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
				displayName: "Alice",
				loginEmail: "alice@example.com",
				organizationNames: ["Sales"],
				positionNames: ["Manager"],
				roleName: "Owner",
				todayUsageCount: 7,
				accountStatus: "active" as const,
			},
		],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};

export const Empty = {
	args: {
		users: [],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
