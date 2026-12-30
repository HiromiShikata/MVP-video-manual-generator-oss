import { canRegisterSkill } from "../../domain/permission/skillProficiencyPermission";
import { parseSkillId } from "../../domain/shared/ids";
import { normalizeNameForMatch } from "../../domain/skill/normalizeNameForMatch";
import { createSkill } from "../../domain/skill/Skill";
import type { User } from "../../domain/user/User";
import {
	active,
	directoryData,
	type SkillUseCaseDependencies,
} from "./skillSupport";

export const createSkillCreateUseCase =
	(deps: SkillUseCaseDependencies) =>
	async (input: { viewer: User; skillName: string; workIds: string[] }) => {
		if (!active(input.viewer)) return { status: "forbidden" as const };
		const { roles } = await directoryData(deps, input.viewer.tenantId);
		if (
			deps.userDirectory !== undefined &&
			!canRegisterSkill({ viewer: input.viewer, roles })
		)
			return { status: "forbidden" as const };
		for (const workId of input.workIds) {
			const tenantId = await deps.workLookup?.findWorkTenantId({ workId });
			if (tenantId !== input.viewer.tenantId)
				return { status: "badRequest" as const, reason: "unknownWork" };
		}
		const normalizedSkillName = normalizeNameForMatch(
			input.skillName,
		).toLocaleLowerCase();
		const existing = await deps.skillRepository.findSkillByNormalizedName({
			tenantId: input.viewer.tenantId,
			normalizedSkillName,
		});
		if (existing !== null) {
			if (input.workIds.length > 0)
				await deps.skillRepository.saveSkillWorks({
					tenantId: input.viewer.tenantId,
					skillWorks: input.workIds.map((workId) => ({
						skillId: existing.skillId,
						workId,
						linkStatus: "linked" as const,
					})),
				});
			return {
				status: "ok" as const,
				skillId: existing.skillId,
				created: false,
			};
		}
		const skillId = parseSkillId(deps.newId());
		if (skillId === null)
			return { status: "badRequest" as const, reason: "invalidId" };
		const created = createSkill({
			skillId,
			tenantId: input.viewer.tenantId,
			skillName: input.skillName,
			createdByUserId: input.viewer.userId,
			createdAt: deps.now(),
			workIds: input.workIds,
		});
		if (created.status === "error")
			return { status: "badRequest" as const, reason: created.reason };
		await deps.skillRepository.saveSkillWithWorks({
			tenantId: input.viewer.tenantId,
			skill: created.skill,
			skillWorks: created.skillWorks,
		});
		return {
			status: "ok" as const,
			skillId: created.skill.skillId,
			created: true,
		};
	};
