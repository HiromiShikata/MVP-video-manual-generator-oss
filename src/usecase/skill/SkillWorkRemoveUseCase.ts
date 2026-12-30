import { canRegisterSkill } from "../../domain/permission/skillProficiencyPermission";
import { excludeSkillWork } from "../../domain/skill/Skill";
import type { User } from "../../domain/user/User";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
} from "./skillSupport";

export const createSkillWorkRemoveUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; skillId: string; workId: string }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const skill = await deps.skillRepository.findSkillById({
			tenantId: input.viewer.tenantId,
			skillId: input.skillId as never,
		});
		if (skill === null) return { status: "notFound" as const };
		const { roles } = await directoryData(deps, input.viewer.tenantId);
		if (!canRegisterSkill({ viewer: input.viewer, roles }))
			return { status: "forbidden" as const };
		const current = (
			await deps.skillRepository.listSkillWorks({
				tenantId: input.viewer.tenantId,
				skillId: skill.skillId,
			})
		).find((work) => work.workId === input.workId);
		if (current === undefined) return { status: "notFound" as const };
		const result = excludeSkillWork(current);
		if (result.status === "ok")
			await deps.skillRepository.saveSkillWorks({
				tenantId: input.viewer.tenantId,
				skillWorks: [result.skillWork],
			});
		return { status: "ok" as const };
	};
