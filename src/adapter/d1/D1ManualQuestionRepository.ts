import type {
	ManualId,
	ManualQuestionId,
	SkillId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualQuestion } from "../../domain/skill/ManualQuestion";
import type {
	ManualQuestionRepository,
	SkillManualQuestionCount,
} from "../../domain/skill/ManualQuestionRepository";
import type { D1SkillDatabase } from "./D1SkillDatabase";

type ManualQuestionRow = {
	manual_question_id: string;
	manual_id: string;
	manual_version_number: number;
	step_number: number;
	asked_by_user_id: string;
	question_text: string;
	asked_at: string;
	answered_by_user_id: string | null;
	answer_text: string | null;
	answered_at: string | null;
};

const mapManualQuestion = (row: ManualQuestionRow): ManualQuestion => ({
	manualQuestionId: row.manual_question_id as ManualQuestionId,
	manualId: row.manual_id as ManualId,
	manualVersionNumber: row.manual_version_number,
	stepNumber: row.step_number,
	askedByUserId: row.asked_by_user_id as UserId,
	questionText: row.question_text,
	askedAt: row.asked_at as UtcIso8601,
	answer:
		row.answered_by_user_id === null ||
		row.answer_text === null ||
		row.answered_at === null
			? null
			: {
					answeredByUserId: row.answered_by_user_id as UserId,
					answerText: row.answer_text,
					answeredAt: row.answered_at as UtcIso8601,
				},
});

const selectColumns =
	"SELECT manual_question_id, manual_id, manual_version_number, step_number, asked_by_user_id, question_text, asked_at, answered_by_user_id, answer_text, answered_at FROM manual_questions";

export class D1ManualQuestionRepository implements ManualQuestionRepository {
	constructor(private readonly database: D1SkillDatabase) {}

	async saveManualQuestion(input: {
		tenantId: TenantId;
		question: ManualQuestion;
	}): Promise<void> {
		const { tenantId, question } = input;
		await this.database
			.prepare(
				"INSERT INTO manual_questions (manual_question_id, tenant_id, manual_id, manual_version_number, step_number, asked_by_user_id, question_text, asked_at, answered_by_user_id, answer_text, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (manual_question_id) DO UPDATE SET answered_by_user_id = excluded.answered_by_user_id, answer_text = excluded.answer_text, answered_at = excluded.answered_at",
			)
			.bind(
				question.manualQuestionId,
				tenantId,
				question.manualId,
				question.manualVersionNumber,
				question.stepNumber,
				question.askedByUserId,
				question.questionText,
				question.askedAt,
				question.answer?.answeredByUserId ?? null,
				question.answer?.answerText ?? null,
				question.answer?.answeredAt ?? null,
			)
			.run();
	}

	async findManualQuestionById(input: {
		tenantId: TenantId;
		manualQuestionId: ManualQuestionId;
	}): Promise<ManualQuestion | null> {
		const row = await this.database
			.prepare(
				`${selectColumns} WHERE tenant_id = ? AND manual_question_id = ?`,
			)
			.bind(input.tenantId, input.manualQuestionId)
			.first<ManualQuestionRow>();
		return row === null ? null : mapManualQuestion(row);
	}

	async listManualQuestions(input: {
		tenantId: TenantId;
		manualId: ManualId;
	}): Promise<ManualQuestion[]> {
		const result = await this.database
			.prepare(
				`${selectColumns} WHERE tenant_id = ? AND manual_id = ? ORDER BY manual_version_number, step_number, asked_at, manual_question_id`,
			)
			.bind(input.tenantId, input.manualId)
			.all<ManualQuestionRow>();
		return result.results.map(mapManualQuestion);
	}

	async listUnansweredManualQuestions(input: {
		tenantId: TenantId;
	}): Promise<ManualQuestion[]> {
		const result = await this.database
			.prepare(
				`${selectColumns} WHERE tenant_id = ? AND answered_by_user_id IS NULL ORDER BY asked_at, manual_question_id`,
			)
			.bind(input.tenantId)
			.all<ManualQuestionRow>();
		return result.results.map(mapManualQuestion);
	}

	async listManualQuestionCountsBySkill(input: {
		tenantId: TenantId;
		skillId: SkillId;
	}): Promise<SkillManualQuestionCount[]> {
		const result = await this.database
			.prepare(
				`SELECT q.asked_by_user_id AS asked_by_user_id, COUNT(*) AS question_count
				FROM manual_questions q
				INNER JOIN manuals m ON m.manual_id = q.manual_id
				INNER JOIN skill_works sw ON sw.work_id = m.work_id AND sw.skill_id = ? AND sw.tenant_id = ? AND sw.link_status = 'linked'
				WHERE q.tenant_id = ?
				GROUP BY q.asked_by_user_id
				ORDER BY q.asked_by_user_id`,
			)
			.bind(input.skillId, input.tenantId, input.tenantId)
			.all<{ asked_by_user_id: string; question_count: number }>();
		return result.results.map((row) => ({
			askedByUserId: row.asked_by_user_id as UserId,
			questionCount: row.question_count,
		}));
	}

	async listManualQuestionCountsByTenant(input: {
		tenantId: TenantId;
	}): Promise<Array<SkillManualQuestionCount & { skillId: SkillId }>> {
		const result = await this.database
			.prepare(
				"SELECT sw.skill_id AS skill_id, q.asked_by_user_id AS asked_by_user_id, COUNT(*) AS question_count FROM manual_questions q INNER JOIN manuals m ON m.manual_id = q.manual_id INNER JOIN skill_works sw ON sw.work_id = m.work_id AND sw.tenant_id = ? AND sw.link_status = 'linked' WHERE q.tenant_id = ? GROUP BY sw.skill_id, q.asked_by_user_id",
			)
			.bind(input.tenantId, input.tenantId)
			.all<{
				skill_id: string;
				asked_by_user_id: string;
				question_count: number;
			}>();
		return result.results.map((row) => ({
			skillId: row.skill_id as SkillId,
			askedByUserId: row.asked_by_user_id as UserId,
			questionCount: row.question_count,
		}));
	}
}
