import type { TenantId } from "../../domain/shared/ids";
import { selectWorkIdsToAutoLink } from "../../domain/skill/skillWorkLinking";
import type { SkillUseCaseDependencies } from "./skillSupport";

export const createSkillWorkAutoLinkUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: {
		tenantId: TenantId;
		newWorks: { workId: string; workName: string }[];
	}) => {
		const skills = await deps.skillRepository.listSkills({
			tenantId: input.tenantId,
		});
		const linkedWorkIds: string[] = [];
		for (const skill of skills) {
			const existing = await deps.skillRepository.listSkillWorks({
				tenantId: input.tenantId,
				skillId: skill.skillId,
			});
			if (existing.length > 0) continue;
			const selected = selectWorkIdsToAutoLink({
				skillName: skill.skillName,
				works: input.newWorks,
				skillWorks: existing,
				excludedWorkNames: existing
					.filter((work) => work.linkStatus === "excluded")
					.map(() => skill.skillName),
			});
			if (selected.length > 0) {
				await deps.skillRepository.saveSkillWorks({
					tenantId: input.tenantId,
					skillWorks: selected.map((workId) => ({
						skillId: skill.skillId,
						workId,
						linkStatus: "linked" as const,
					})),
				});
				linkedWorkIds.push(...selected);
			}
		}
		return { status: "ok" as const, linkedWorkIds };
	};
