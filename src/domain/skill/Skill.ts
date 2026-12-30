import type { SkillId, TenantId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import { normalizeNameForMatch } from "./normalizeNameForMatch";

export interface Skill {
	skillId: SkillId;
	tenantId: TenantId;
	skillName: string;
	createdByUserId: UserId;
	createdAt: UtcIso8601;
}

export interface SkillWork {
	skillId: SkillId;
	workId: string;
	linkStatus: "linked" | "excluded";
}

export interface SkillCreationInput {
	skillId: SkillId;
	tenantId: TenantId;
	skillName: string;
	createdByUserId: UserId;
	createdAt: UtcIso8601;
	workIds: string[];
}

export type SkillCreationResult =
	| { status: "ok"; skill: Skill; skillWorks: SkillWork[] }
	| {
			status: "error";
			reason: "emptySkillName" | "duplicateWorkId";
	  };

export const createSkill = (input: SkillCreationInput): SkillCreationResult => {
	const skillName = input.skillName.trim();
	if (normalizeNameForMatch(skillName) === "")
		return { status: "error", reason: "emptySkillName" };
	if (new Set(input.workIds).size !== input.workIds.length)
		return { status: "error", reason: "duplicateWorkId" };
	return {
		status: "ok",
		skill: {
			skillId: input.skillId,
			tenantId: input.tenantId,
			skillName,
			createdByUserId: input.createdByUserId,
			createdAt: input.createdAt,
		},
		skillWorks: input.workIds.map((workId) => ({
			skillId: input.skillId,
			workId,
			linkStatus: "linked",
		})),
	};
};

export type SkillWorkChangeResult =
	| { status: "ok"; skillWork: SkillWork }
	| { status: "error"; reason: "alreadyLinked" | "alreadyExcluded" };

export const linkSkillWork = (skillWork: SkillWork): SkillWorkChangeResult =>
	skillWork.linkStatus === "linked"
		? { status: "error", reason: "alreadyLinked" }
		: { status: "ok", skillWork: { ...skillWork, linkStatus: "linked" } };

export const excludeSkillWork = (
	skillWork: SkillWork,
): SkillWorkChangeResult =>
	skillWork.linkStatus === "excluded"
		? { status: "error", reason: "alreadyExcluded" }
		: { status: "ok", skillWork: { ...skillWork, linkStatus: "excluded" } };
