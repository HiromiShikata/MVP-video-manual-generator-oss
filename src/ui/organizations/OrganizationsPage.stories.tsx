import { withEmptyStateFlagOn } from "../EmptyListLine";
import { OrganizationsPage } from "./OrganizationsPage";
export default {
	title: "Pages/OrganizationsPage",
	component: OrganizationsPage,
	decorators: [withEmptyStateFlagOn],
};
export const Default = {
	args: {
		organizations: [
			{ organizationId: "organization-1", organizationName: "営業部" },
		],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};

export const Empty = {
	args: {
		organizations: [],
		tenants: [{ tenantId: "tenant-1", tenantName: "Tenant One" }],
	},
};
