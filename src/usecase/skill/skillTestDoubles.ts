import type { Manual } from "../../domain/manual/Manual";
import type { Organization } from "../../domain/organization/Organization";
import type { OrganizationRepository } from "../../domain/organization/OrganizationRepository";
import type { Position } from "../../domain/position/Position";
import type { Role } from "../../domain/role/Role";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type { ManualQuestion } from "../../domain/skill/ManualQuestion";
import type { ManualQuestionRepository } from "../../domain/skill/ManualQuestionRepository";
import type { ManualReading } from "../../domain/skill/ManualReading";
import type { ManualReadingRepository } from "../../domain/skill/ManualReadingRepository";
import type { Skill, SkillWork } from "../../domain/skill/Skill";
import type { SkillAssessment } from "../../domain/skill/SkillAssessment";
import type { SkillAssessmentRepository } from "../../domain/skill/SkillAssessmentRepository";
import type { SkillRepository } from "../../domain/skill/SkillRepository";
import type { SkillSharingRequest } from "../../domain/skill/SkillSharingRequest";
import type { SkillSharingRequestRepository } from "../../domain/skill/SkillSharingRequestRepository";
import type { SkillWorkOccurrenceRepository } from "../../domain/skill/SkillWorkOccurrenceRepository";
import type { SkillWorkOccurrence } from "../../domain/skill/skillOccurrences";
import type { UserDirectory } from "../../domain/usecase/ports";
import type { User } from "../../domain/user/User";
import type { ManualLookup } from "../manual/manualPorts";

export class InMemorySkillRepository implements SkillRepository {
	readonly skills: Skill[] = [];
	readonly skillWorks: SkillWork[] = [];
	async saveSkillWithWorks(input: {
		tenantId: TenantId;
		skill: Skill;
		skillWorks: SkillWork[];
	}) {
		this.skills.push(input.skill);
		this.skillWorks.push(...input.skillWorks);
	}
	async saveSkillWorks(input: { tenantId: TenantId; skillWorks: SkillWork[] }) {
		for (const skillWork of input.skillWorks) {
			const index = this.skillWorks.findIndex(
				(current) =>
					current.skillId === skillWork.skillId &&
					current.workId === skillWork.workId,
			);
			if (index < 0) this.skillWorks.push(skillWork);
			else this.skillWorks[index] = skillWork;
		}
	}
	async findSkillById(input: {
		tenantId: TenantId;
		skillId: Skill["skillId"];
	}) {
		return (
			this.skills.find(
				(skill) =>
					skill.tenantId === input.tenantId && skill.skillId === input.skillId,
			) ?? null
		);
	}
	async findSkillByNormalizedName(input: {
		tenantId: TenantId;
		normalizedSkillName: string;
	}) {
		return (
			this.skills.find(
				(skill) =>
					skill.tenantId === input.tenantId &&
					skill.skillName.normalize("NFKC").trim().toLocaleLowerCase() ===
						input.normalizedSkillName,
			) ?? null
		);
	}
	async listSkills(input: { tenantId: TenantId }) {
		return this.skills.filter((skill) => skill.tenantId === input.tenantId);
	}
	async listSkillWorks(input: {
		tenantId: TenantId;
		skillId: Skill["skillId"];
	}) {
		const skill = this.skills.find(
			(candidate) =>
				candidate.tenantId === input.tenantId &&
				candidate.skillId === input.skillId,
		);
		return skill === undefined
			? []
			: this.skillWorks.filter(
					(skillWork) => skillWork.skillId === skill.skillId,
				);
	}
}

export class InMemorySkillAssessmentRepository
	implements SkillAssessmentRepository
{
	readonly assessments: SkillAssessment[] = [];
	async appendSkillAssessment(input: {
		tenantId: TenantId;
		assessment: SkillAssessment;
	}) {
		this.assessments.push(input.assessment);
	}
	async listSkillAssessments(input: {
		tenantId: TenantId;
		skillId: SkillAssessment["skillId"];
	}) {
		return this.assessments.filter((assessment) => {
			return assessment.skillId === input.skillId;
		});
	}
}

export class InMemorySkillSharingRequestRepository
	implements SkillSharingRequestRepository
{
	readonly requests: SkillSharingRequest[] = [];
	async saveSkillSharingRequest(input: {
		tenantId: TenantId;
		request: SkillSharingRequest;
	}) {
		this.requests.push(input.request);
	}
	async findSkillSharingRequestById(input: {
		tenantId: TenantId;
		skillSharingRequestId: SkillSharingRequest["skillSharingRequestId"];
	}) {
		return (
			this.requests.find(
				(request) =>
					request.skillSharingRequestId === input.skillSharingRequestId,
			) ?? null
		);
	}
	async listSkillSharingRequests(input: {
		tenantId: TenantId;
		filter: {
			skillId?: SkillSharingRequest["skillId"];
			recipientUserId?: UserId;
			requestStatus?: SkillSharingRequest["requestStatus"];
		};
	}) {
		return this.requests.filter(
			(request) =>
				(input.filter.skillId === undefined ||
					request.skillId === input.filter.skillId) &&
				(input.filter.recipientUserId === undefined ||
					request.recipientUserId === input.filter.recipientUserId) &&
				(input.filter.requestStatus === undefined ||
					request.requestStatus === input.filter.requestStatus),
		);
	}
}

export class InMemorySkillWorkOccurrenceRepository
	implements SkillWorkOccurrenceRepository
{
	constructor(readonly occurrences: SkillWorkOccurrence[] = []) {}
	async listSkillWorkOccurrences(input: {
		tenantId: TenantId;
		workIds: string[];
	}) {
		void input.tenantId;
		const workIdSet = new Set(input.workIds);
		return this.occurrences.filter((occurrence) =>
			workIdSet.has(occurrence.workId),
		);
	}
}

export class InMemoryManualQuestionRepository
	implements ManualQuestionRepository
{
	readonly questions: ManualQuestion[] = [];
	async saveManualQuestion(input: {
		tenantId: TenantId;
		question: ManualQuestion;
	}) {
		const index = this.questions.findIndex(
			(question) =>
				question.manualQuestionId === input.question.manualQuestionId,
		);
		if (index < 0) this.questions.push(input.question);
		else this.questions[index] = input.question;
	}
	async findManualQuestionById(input: {
		tenantId: TenantId;
		manualQuestionId: ManualQuestion["manualQuestionId"];
	}) {
		return (
			this.questions.find(
				(question) => question.manualQuestionId === input.manualQuestionId,
			) ?? null
		);
	}
	async listManualQuestions(input: {
		tenantId: TenantId;
		manualId: ManualQuestion["manualId"];
	}) {
		return this.questions.filter(
			(question) => question.manualId === input.manualId,
		);
	}
	async listUnansweredManualQuestions() {
		return this.questions.filter((question) => question.answer === null);
	}
}

export class InMemoryManualReadingRepository
	implements ManualReadingRepository
{
	readonly readings: ManualReading[] = [];
	async saveManualReading(input: {
		tenantId: TenantId;
		reading: ManualReading;
	}) {
		this.readings.push(input.reading);
	}
	async listManualReadings(input: {
		tenantId: TenantId;
		manualId: ManualReading["manualId"];
	}) {
		return this.readings.filter(
			(reading) => reading.manualId === input.manualId,
		);
	}
}

export class InMemoryUserDirectory implements UserDirectory {
	constructor(
		readonly users: User[],
		readonly roles: Role[] = [],
		readonly positions: Position[] = [],
	) {}
	async findUserById(userId: UserId) {
		return this.users.find((user) => user.userId === userId) ?? null;
	}
	async listUsersByTenantId(tenantId: TenantId) {
		return this.users.filter((user) => user.tenantId === tenantId);
	}
	async listPositionsByTenantId(tenantId: TenantId) {
		return this.positions.filter((position) => position.tenantId === tenantId);
	}
	async listRolesByTenantId(tenantId: TenantId) {
		return this.roles.filter(
			(role) => role.tenantId === tenantId || role.tenantId === null,
		);
	}
	async listSuperUserRoles() {
		return this.roles.filter((role) => role.roleKind === "superUser");
	}
}

export class InMemoryManualLookup implements ManualLookup {
	constructor(
		readonly manuals: Manual[] = [],
		readonly tenantIds = new Map<string, TenantId>(),
	) {}
	async findManualById(input: { manualId: Manual["manualId"] }) {
		return (
			this.manuals.find((manual) => manual.manualId === input.manualId) ?? null
		);
	}
	async findManualTenantId(input: { manualId: Manual["manualId"] }) {
		return this.tenantIds.get(input.manualId) ?? null;
	}
}

export class InMemoryOrganizationRepository implements OrganizationRepository {
	constructor(readonly organizations: Organization[] = []) {}
	async listOrganizations(input: { tenantId: TenantId | null }) {
		return this.organizations.filter(
			(organization) =>
				input.tenantId === null || organization.tenantId === input.tenantId,
		);
	}
	async saveOrganization(organization: Organization) {
		this.organizations.push(organization);
	}
}

export const fixedNow = () => "2026-12-30T00:00:00.000Z" as never;
export const fixedId = () => "generated-id";
