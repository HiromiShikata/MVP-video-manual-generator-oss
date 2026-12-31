import type { TenantId } from "../../domain/shared/ids";
import { selectWorkIdsToAutoLink } from "../../domain/skill/skillWorkLinking";
import type { WorkAnalysisWorkReader } from "./skillPorts";
import type { SkillUseCaseDependencies } from "./skillSupport";

export const createSkillWorkAutoLinkUseCase =
	(
		deps: SkillUseCaseDependencies & {
			workAnalysisWorkReader?: WorkAnalysisWorkReader;
		},
	) =>
	async (input: {
		tenantId: TenantId;
		newWorks?: { workId: string; workName: string }[];
		workAnalysisId?: string;
	}) => {
		const newWorks =
			input.newWorks ??
			(await (async () => {
				if (input.workAnalysisId === undefined) return [];
				if (deps.workAnalysisWorkReader === undefined)
					throw new Error("Work analysis work reader is required");
				return deps.workAnalysisWorkReader.listWorksByWorkAnalysisId({
					workAnalysisId: input.workAnalysisId,
				});
			})());
		const skills = await deps.skillRepository.listSkills({
			tenantId: input.tenantId,
		});
		const linkedWorkIds: string[] = [];
		if (
			!deps.skillRepository.listSkillWorksByTenant ||
			!deps.workAnalysisWorkReader?.listWorksByTenantId
		)
			throw new Error("Skill auto-link batch readers are required");
		const allSkillWorks = await deps.skillRepository.listSkillWorksByTenant({
			tenantId: input.tenantId,
		});
		const existingWorkNames =
			await deps.workAnalysisWorkReader.listWorksByTenantId({
				tenantId: input.tenantId,
			});
		for (const skill of skills) {
			const existing = allSkillWorks.filter(
				(skillWork) => skillWork.skillId === skill.skillId,
			);
			const existingWorkNamesById = new Map(
				existingWorkNames.map((work) => [work.workId, work.workName]),
			);
			if (
				existing.some((work) => work.linkStatus === "excluded") &&
				existingWorkNamesById.size === 0
			)
				continue;
			const selected = selectWorkIdsToAutoLink({
				skillName: skill.skillName,
				works: newWorks,
				skillWorks: existing,
				excludedWorkNames: existing
					.filter((work) => work.linkStatus === "excluded")
					.map((work) => existingWorkNamesById.get(work.workId))
					.filter((workName): workName is string => workName !== undefined),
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
