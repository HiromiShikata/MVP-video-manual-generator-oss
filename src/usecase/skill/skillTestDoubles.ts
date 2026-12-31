import type { Manual } from "../../domain/manual/Manual";
import type { ManualFeedback } from "../../domain/manual/ManualFeedback";
import type { ManualVersion } from "../../domain/manual/ManualVersion";
import type { VideoEditInstruction } from "../../domain/manual/VideoEditInstruction";
import type { Organization } from "../../domain/organization/Organization";
import type { OrganizationRepository } from "../../domain/organization/OrganizationRepository";
import type { Position } from "../../domain/position/Position";
import type { Role } from "../../domain/role/Role";
import type { TenantId, UserId } from "../../domain/shared/ids";
import type { WorkSharingRequest } from "../../domain/sharing/WorkSharingRequest";
import type { ManualQuestion } from "../../domain/skill/ManualQuestion";
import type { ManualQuestionRepository } from "../../domain/skill/ManualQuestionRepository";
import type { ManualReading } from "../../domain/skill/ManualReading";
import type { ManualReadingRepository } from "../../domain/skill/ManualReadingRepository";
import { normalizeNameForMatch } from "../../domain/skill/normalizeNameForMatch";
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
import type { ManualLookup, ManualRepository } from "../manual/manualPorts";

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
					normalizeNameForMatch(skill.skillName) === input.normalizedSkillName,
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
	async listSkillWorksByTenant(input: { tenantId: TenantId }) {
		return this.skillWorks.filter((skillWork) =>
			this.skills.some(
				(skill) =>
					skill.skillId === skillWork.skillId &&
					skill.tenantId === input.tenantId,
			),
		);
	}
}

export class InMemorySkillAssessmentRepository
	implements SkillAssessmentRepository
{
	readonly assessments: SkillAssessment[] = [];
	async listSkillAssessmentsByAssessedUser(input: {
		tenantId: TenantId;
		assessedUserId: UserId;
	}) {
		return this.assessments.filter(
			(assessment) => assessment.assessedUserId === input.assessedUserId,
		);
	}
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
	async listSkillAssessmentsByTenant(input: { tenantId: TenantId }) {
		void input;
		return [...this.assessments];
	}
}

export class InMemorySkillSharingRequestRepository
	implements SkillSharingRequestRepository
{
	readonly workSharingRequests: WorkSharingRequest[] = [];
	constructor(readonly requests: SkillSharingRequest[] = []) {}

	async storeSkillSharingRequestWithWorkSharingRequest(input: {
		tenantId: TenantId;
		request: SkillSharingRequest;
		workSharingRequest: WorkSharingRequest;
	}) {
		if (
			this.requests.some(
				(request) =>
					request.skillId === input.request.skillId &&
					request.recipientUserId === input.request.recipientUserId &&
					request.requestStatus === "unanswered",
			)
		)
			return { status: "duplicateUnansweredRequest" as const };
		this.requests.push(input.request);
		this.workSharingRequests.push(input.workSharingRequest);
		return { status: "created" as const };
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
	async listSkillSharingRequestsByTenant(input: { tenantId: TenantId }) {
		void input;
		return [...this.requests];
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
	async listSkillWorkOccurrencesByTenant(input: { tenantId: TenantId }) {
		void input;
		return [...this.occurrences];
	}
}

export class InMemoryManualQuestionRepository
	implements ManualQuestionRepository
{
	readonly questions: ManualQuestion[] = [];
	async listManualQuestionCountsBySkill(input: {
		tenantId: TenantId;
		skillId: Skill["skillId"];
	}) {
		void input;
		return [];
	}
	async listManualQuestionCountsByTenant(input: { tenantId: TenantId }) {
		void input;
		return [];
	}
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
	async listUnansweredManualQuestions(input: { tenantId: TenantId }) {
		void input.tenantId;
		return this.questions.filter((question) => question.answer === null);
	}
}

export class InMemoryManualReadingRepository
	implements ManualReadingRepository
{
	constructor(readonly readings: ManualReading[] = []) {}
	async listManualReadingStatuses(input: {
		tenantId: TenantId;
		readerUserId: UserId;
	}) {
		void input;
		return [];
	}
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
	async listManualReadingsByTenant(input: { tenantId: TenantId }) {
		void input;
		return [...this.readings];
	}
}

export class InMemoryManualRepository implements ManualRepository {
	constructor(
		readonly manuals: Manual[] = [],
		readonly versions: ManualVersion[] = [],
	) {}
	async findManualByWorkId(input: { workId: string }) {
		return (
			this.manuals.find((manual) => manual.workId === input.workId) ?? null
		);
	}
	async saveManual(manual: Manual) {
		this.manuals.push(manual);
	}
	async updateVoiceReuseAllowed(input: {
		manualId: string;
		voiceReuseAllowed: boolean;
	}) {
		const manual = this.manuals.find(
			(candidate) => candidate.manualId === input.manualId,
		);
		if (manual) manual.voiceReuseAllowed = input.voiceReuseAllowed;
	}
	async listManualVersionsByManualId(input: { manualId: string }) {
		return this.versions.filter(
			(version) => version.manualId === input.manualId,
		);
	}
	async listManualVersionsByTenantId(_input: { tenantId: TenantId }) {
		return [...this.versions];
	}
	async saveManualVersion(version: ManualVersion) {
		this.versions.push(version);
	}
	async deleteManualVersion(input: {
		manualId: string;
		manualVersionNumber: number;
	}) {
		const index = this.versions.findIndex(
			(version) =>
				version.manualId === input.manualId &&
				version.manualVersionNumber === input.manualVersionNumber,
		);
		if (index >= 0) this.versions.splice(index, 1);
	}
	async updateManualVersionArtifactKinds(input: {
		manualId: string;
		manualVersionNumber: number;
		artifactKinds: ("video" | "document")[];
	}) {
		const version = this.versions.find(
			(candidate) =>
				candidate.manualId === input.manualId &&
				candidate.manualVersionNumber === input.manualVersionNumber,
		);
		if (version) version.artifactKinds = input.artifactKinds;
	}
	async listManualFeedbacksByVersion(_input: {
		manualId: string;
		manualVersionNumber: number;
	}): Promise<ManualFeedback[]> {
		return [];
	}
	async saveManualFeedback(_feedback: ManualFeedback) {}
	async listVideoEditInstructionsByVersion(_input: {
		manualId: string;
		manualVersionNumber: number;
	}): Promise<VideoEditInstruction[]> {
		return [];
	}
	async saveVideoEditInstruction(_instruction: VideoEditInstruction) {}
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
	async listManualsByTenantId(input: { tenantId: TenantId }) {
		return this.manuals.filter(
			(manual) => this.tenantIds.get(manual.manualId) === input.tenantId,
		);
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
	async saveOrganizations(organizations: Organization[]) {
		this.organizations.push(...organizations);
	}
}

export const fixedNow = () => "2026-12-30T00:00:00.000Z" as never;
export const fixedId = () => "generated-id";
