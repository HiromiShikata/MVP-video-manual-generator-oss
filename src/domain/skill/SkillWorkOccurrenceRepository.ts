import type { TenantId } from "../shared/ids";
import type { SkillWorkOccurrence } from "./skillOccurrences";

export interface SkillWorkOccurrenceRepository {
	/**
	 * Every occurrence of the given works across all work analyses of the tenant.
	 * Each occurrence carries the analysis it came from, so the caller can apply
	 * selectCountedSkillWorkOccurrences to count a recording once.
	 */
	listSkillWorkOccurrences(input: {
		tenantId: TenantId;
		workIds: string[];
	}): Promise<SkillWorkOccurrence[]>;
	listSkillWorkOccurrencesByTenant?(input: {
		tenantId: TenantId;
	}): Promise<SkillWorkOccurrence[]>;
}
