import type {
	ManualId,
	ManualQuestionId,
	SkillId,
	TenantId,
	UserId,
} from "../shared/ids";
import type { ManualQuestion } from "./ManualQuestion";

export interface SkillManualQuestionCount {
	askedByUserId: UserId;
	questionCount: number;
}

export interface ManualQuestionRepository {
	listManualQuestionCountsBySkill(input: {
		tenantId: TenantId;
		skillId: SkillId;
	}): Promise<SkillManualQuestionCount[]>;
	listManualQuestionCountsByTenant?(input: {
		tenantId: TenantId;
	}): Promise<Array<SkillManualQuestionCount & { skillId: SkillId }>>;
	/** Saves the question, including its answer when it has one. */
	saveManualQuestion(input: {
		tenantId: TenantId;
		question: ManualQuestion;
	}): Promise<void>;
	findManualQuestionById(input: {
		tenantId: TenantId;
		manualQuestionId: ManualQuestionId;
	}): Promise<ManualQuestion | null>;
	listManualQuestions(input: {
		tenantId: TenantId;
		manualId: ManualId;
	}): Promise<ManualQuestion[]>;
	listUnansweredManualQuestions(input: {
		tenantId: TenantId;
	}): Promise<ManualQuestion[]>;
}
