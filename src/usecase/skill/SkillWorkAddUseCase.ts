import { canRegisterSkill } from "../../domain/permission/skillProficiencyPermission";
import { parseSkillId } from "../../domain/shared/ids";
import { linkSkillWork } from "../../domain/skill/Skill";
import type { User } from "../../domain/user/User";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
} from "./skillSupport";

export const createSkillWorkAddUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; skillId: string; workIds: string[] }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const skillId = parseSkillId(input.skillId);
		if (skillId === null)
			return { status: "badRequest" as const, reason: "invalidId" };
		const skill = await deps.skillRepository.findSkillById({
			tenantId: input.viewer.tenantId,
			skillId,
		});
		if (skill === null) return { status: "notFound" as const };
		const { roles } = await directoryData(deps, input.viewer.tenantId);
		if (!canRegisterSkill({ viewer: input.viewer, roles }))
			return { status: "forbidden" as const };
		const current = await deps.skillRepository.listSkillWorks({
			tenantId: input.viewer.tenantId,
			skillId: skill.skillId,
		});
		const changes = [];
		for (const workId of input.workIds) {
			if (
				(await deps.workLookup?.findWorkTenantId({ workId })) !==
				input.viewer.tenantId
			)
				return { status: "badRequest" as const, reason: "unknownWork" };
			const found = current.find((work) => work.workId === workId);
			const result = linkSkillWork(
				found ?? { skillId: skill.skillId, workId, linkStatus: "excluded" },
			);
			if (result.status === "ok") changes.push(result.skillWork);
		}
		await deps.skillRepository.saveSkillWorks({
			tenantId: input.viewer.tenantId,
			skillWorks: changes,
		});
		return { status: "ok" as const };
	};
