import type { OrganizationId } from "../shared/ids";

export type UserOrganization = {
	userId: string;
	organizationId: OrganizationId;
};
