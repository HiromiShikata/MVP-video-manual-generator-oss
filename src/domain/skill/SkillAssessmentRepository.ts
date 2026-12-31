import type { SkillId, TenantId, UserId } from "../shared/ids";
import type { SkillAssessment } from "./SkillAssessment";

export interface SkillAssessmentRepository {
	listSkillAssessmentsByAssessedUser(input: {
		tenantId: TenantId;
		assessedUserId: UserId;
	}): Promise<SkillAssessment[]>;
	/** Append only: an assessment is never updated or deleted. */
	appendSkillAssessment(input: {
		tenantId: TenantId;
		assessment: SkillAssessment;
	}): Promise<void>;
	listSkillAssessments(input: {
		tenantId: TenantId;
		skillId: SkillId;
	}): Promise<SkillAssessment[]>;
	listSkillAssessmentsByTenant?(input: {
		tenantId: TenantId;
	}): Promise<SkillAssessment[]>;
}
