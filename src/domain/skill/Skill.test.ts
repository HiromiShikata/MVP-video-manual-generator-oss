import { describe, expect, it } from "vitest";
import type { SkillId, TenantId, UserId } from "../shared/ids";
import type { UtcIso8601 } from "../shared/UtcIso8601";
import {
	createSkill,
	excludeSkillWork,
	linkSkillWork,
	type SkillWork,
} from "./Skill";

const skillId = "skill-1" as SkillId;
const tenantId = "tenant-1" as TenantId;
const createdByUserId = "user-1" as UserId;
const createdAt = "2026-12-30T00:00:00.000Z" as UtcIso8601;

describe("skill creation", () => {
	it.each([
		{ skillName: "", workIds: ["work-1"], reason: "emptySkillName" },
		{ skillName: "  　 ", workIds: ["work-1"], reason: "emptySkillName" },
		{
			skillName: "Invoices",
			workIds: ["work-1", "work-1"],
			reason: "duplicateWorkId",
		},
	])(
		"rejects the skill name $skillName with $reason",
		({ skillName, workIds, reason }) => {
			expect(
				createSkill({
					skillId,
					tenantId,
					skillName,
					createdByUserId,
					createdAt,
					workIds,
				}),
			).toEqual({ status: "error", reason });
		},
	);

	it("creates the skill with the trimmed name and every work linked", () => {
		expect(
			createSkill({
				skillId,
				tenantId,
				skillName: " Invoice registration ",
				createdByUserId,
				createdAt,
				workIds: ["work-1", "work-2"],
			}),
		).toEqual({
			status: "ok",
			skill: {
				skillId,
				tenantId,
				skillName: "Invoice registration",
				createdByUserId,
				createdAt,
			},
			skillWorks: [
				{ skillId, workId: "work-1", linkStatus: "linked" },
				{ skillId, workId: "work-2", linkStatus: "linked" },
			],
		});
	});
});

describe("skill work link status", () => {
	const linkedWork: SkillWork = {
		skillId,
		workId: "work-1",
		linkStatus: "linked",
	};
	const excludedWork: SkillWork = {
		skillId,
		workId: "work-1",
		linkStatus: "excluded",
	};

	it.each([
		{
			operation: "exclude",
			input: linkedWork,
			result: {
				status: "ok",
				skillWork: { ...linkedWork, linkStatus: "excluded" },
			},
		},
		{
			operation: "exclude",
			input: excludedWork,
			result: { status: "error", reason: "alreadyExcluded" },
		},
		{
			operation: "link",
			input: excludedWork,
			result: {
				status: "ok",
				skillWork: { ...excludedWork, linkStatus: "linked" },
			},
		},
		{
			operation: "link",
			input: linkedWork,
			result: { status: "error", reason: "alreadyLinked" },
		},
	])(
		"$operation of $input.linkStatus work returns $result.status",
		({ operation, input, result }) => {
			const outcome =
				operation === "exclude"
					? excludeSkillWork(input)
					: linkSkillWork(input);
			expect(outcome).toEqual(result);
		},
	);
});
