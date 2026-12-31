import { withEmptyStateFlagOn } from "../EmptyListLine";
import { RolesPage } from "./RolesPage";
export default {
	title: "Pages/RolesPage",
	component: RolesPage,
	decorators: [withEmptyStateFlagOn],
};
export const Default = {
	args: {
		roles: [
			{
				roleId: "role-1",
				roleName: "編集者",
				roleKind: "tenantDefined" as const,
				permissionCodes: ["registerUser"] as const,
			},
		],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};

export const Empty = {
	args: {
		roles: [],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
