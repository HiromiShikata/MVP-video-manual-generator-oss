import type { OrganizationId, SkillId, TenantId } from "../shared/ids";
import type { SkillOrganization } from "./SkillOrganization";

export interface SkillOrganizationRepository {
	listSkillOrganizations(input: {
		tenantId: TenantId;
	}): Promise<SkillOrganization[]>;
	replaceSkillOrganizations(input: {
		tenantId: TenantId;
		skillId: SkillId;
		organizationIds: OrganizationId[];
	}): Promise<void>;
}
