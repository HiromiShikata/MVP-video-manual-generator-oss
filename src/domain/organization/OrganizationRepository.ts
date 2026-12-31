import type { TenantId } from "../shared/ids";
import type { Organization } from "./Organization";
export interface OrganizationRepository {
	listOrganizations(input: {
		tenantId: TenantId | null;
	}): Promise<Organization[]>;
	saveOrganization(organization: Organization): Promise<void>;
	saveOrganizations(organizations: Organization[]): Promise<void>;
}
