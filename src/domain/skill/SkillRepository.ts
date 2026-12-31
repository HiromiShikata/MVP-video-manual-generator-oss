import type { SkillId, TenantId } from "../shared/ids";
import type { Skill, SkillWork } from "./Skill";

export interface SkillRepository {
	saveSkillWithWorks(input: {
		tenantId: TenantId;
		skill: Skill;
		skillWorks: SkillWork[];
	}): Promise<void>;
	saveSkillWorks(input: {
		tenantId: TenantId;
		skillWorks: SkillWork[];
	}): Promise<void>;
	findSkillById(input: {
		tenantId: TenantId;
		skillId: SkillId;
	}): Promise<Skill | null>;
	findSkillByNormalizedName(input: {
		tenantId: TenantId;
		normalizedSkillName: string;
	}): Promise<Skill | null>;
	listSkills(input: { tenantId: TenantId }): Promise<Skill[]>;
	listSkillWorks(input: {
		tenantId: TenantId;
		skillId: SkillId;
	}): Promise<SkillWork[]>;
	listSkillWorksByTenant?(input: { tenantId: TenantId }): Promise<SkillWork[]>;
}
