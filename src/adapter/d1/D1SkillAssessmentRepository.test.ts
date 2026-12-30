import { describe, expect, it } from "vitest";
import type { SkillId, TenantId } from "../../domain/shared/ids";
import { D1SkillAssessmentRepository } from "./D1SkillAssessmentRepository";
import type { D1SkillDatabase, D1SkillStatement } from "./D1SkillDatabase";

const createRowsDatabase = (rows: unknown[]): D1SkillDatabase => {
	const statement: D1SkillStatement = {
		bind: () => statement,
		run: async () => undefined,
		all: async <T>() => ({ results: rows as T[] }),
		first: async () => null,
	};
	return {
		prepare: () => statement,
		batch: async () => [],
	};
};

const validRow = {
	skill_assessment_id: "assessment-1",
	skill_id: "skill-1",
	assessed_user_id: "user-1",
	assessor_user_id: "user-2",
	assessment_kind: "supervisorConfirmation",
	skill_level: 3,
	comment_text: "",
	assessed_at: "2026-01-01T00:00:00Z",
};

describe("D1SkillAssessmentRepository.listSkillAssessments", () => {
	it.each([
		{ name: "level 1 is kept", skillLevel: 1, expectedLevel: 1 },
		{ name: "level 4 is kept", skillLevel: 4, expectedLevel: 4 },
	])("maps a stored row whose $name", async ({ skillLevel, expectedLevel }) => {
		const repository = new D1SkillAssessmentRepository(
			createRowsDatabase([{ ...validRow, skill_level: skillLevel }]),
		);
		const [assessment] = await repository.listSkillAssessments({
			tenantId: "tenant-1" as TenantId,
			skillId: "skill-1" as SkillId,
		});
		expect(assessment.skillLevel).toBe(expectedLevel);
	});

	it.each([
		{ name: "level 0", skillLevel: 0 },
		{ name: "level 5", skillLevel: 5 },
	])("fails loudly on a stored row with $name", async ({ skillLevel }) => {
		const repository = new D1SkillAssessmentRepository(
			createRowsDatabase([{ ...validRow, skill_level: skillLevel }]),
		);
		await expect(
			repository.listSkillAssessments({
				tenantId: "tenant-1" as TenantId,
				skillId: "skill-1" as SkillId,
			}),
		).rejects.toThrow("invalid skill_level");
	});
});
