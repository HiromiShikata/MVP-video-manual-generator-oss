import type {
	SkillAssessmentId,
	SkillId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { SkillAssessment } from "../../domain/skill/SkillAssessment";
import type { SkillAssessmentRepository } from "../../domain/skill/SkillAssessmentRepository";
import { isSkillLevel } from "../../domain/skill/SkillLevel";
import type { D1SkillDatabase } from "./D1SkillDatabase";

type SkillAssessmentRow = {
	skill_assessment_id: string;
	skill_id: string;
	assessed_user_id: string;
	assessor_user_id: string;
	assessment_kind: SkillAssessment["assessmentKind"];
	skill_level: number;
	comment_text: string;
	assessed_at: string;
};

const mapSkillAssessment = (row: SkillAssessmentRow): SkillAssessment => {
	if (!isSkillLevel(row.skill_level))
		throw new Error(
			`skill_assessments row ${row.skill_assessment_id} has an invalid skill_level`,
		);
	return {
		skillAssessmentId: row.skill_assessment_id as SkillAssessmentId,
		skillId: row.skill_id as SkillId,
		assessedUserId: row.assessed_user_id as UserId,
		assessorUserId: row.assessor_user_id as UserId,
		assessmentKind: row.assessment_kind,
		skillLevel: row.skill_level,
		commentText: row.comment_text,
		assessedAt: row.assessed_at as UtcIso8601,
	};
};

export class D1SkillAssessmentRepository implements SkillAssessmentRepository {
	constructor(private readonly database: D1SkillDatabase) {}

	async appendSkillAssessment(input: {
		tenantId: TenantId;
		assessment: SkillAssessment;
	}): Promise<void> {
		const { tenantId, assessment } = input;
		await this.database
			.prepare(
				"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
			)
			.bind(
				assessment.skillAssessmentId,
				tenantId,
				assessment.skillId,
				assessment.assessedUserId,
				assessment.assessorUserId,
				assessment.assessmentKind,
				assessment.skillLevel,
				assessment.commentText,
				assessment.assessedAt,
			)
			.run();
	}

	async listSkillAssessments(input: {
		tenantId: TenantId;
		skillId: SkillId;
	}): Promise<SkillAssessment[]> {
		const result = await this.database
			.prepare(
				"SELECT * FROM skill_assessments WHERE tenant_id = ? AND skill_id = ? ORDER BY assessed_at, skill_assessment_id",
			)
			.bind(input.tenantId, input.skillId)
			.all<SkillAssessmentRow>();
		return result.results.map(mapSkillAssessment);
	}

	async listSkillAssessmentsByAssessedUser(input: {
		tenantId: TenantId;
		assessedUserId: UserId;
	}): Promise<SkillAssessment[]> {
		const result = await this.database
			.prepare(
				"SELECT * FROM skill_assessments WHERE tenant_id = ? AND assessed_user_id = ? ORDER BY assessed_at, skill_assessment_id",
			)
			.bind(input.tenantId, input.assessedUserId)
			.all<SkillAssessmentRow>();
		return result.results.map(mapSkillAssessment);
	}

	async listSkillAssessmentsByTenant(input: {
		tenantId: TenantId;
	}): Promise<SkillAssessment[]> {
		const result = await this.database
			.prepare(
				"SELECT * FROM skill_assessments WHERE tenant_id = ? ORDER BY assessed_at, skill_assessment_id",
			)
			.bind(input.tenantId)
			.all<SkillAssessmentRow>();
		return result.results.map(mapSkillAssessment);
	}
}
