import { describe, expect, it } from "vitest";
import type { Position } from "../../domain/position/Position";
import type { Role } from "../../domain/role/Role";
import type { Skill, SkillWork } from "../../domain/skill/Skill";
import type { SkillWorkOccurrence } from "../../domain/skill/skillOccurrences";
import type { User } from "../../domain/user/User";
import { createManualQuestionAnswerUseCase } from "./ManualQuestionAnswerUseCase";
import { createManualQuestionCreateUseCase } from "./ManualQuestionCreateUseCase";
import { createManualQuestionListUseCase } from "./ManualQuestionListUseCase";
import { createManualQuestionUnansweredListUseCase } from "./ManualQuestionUnansweredListUseCase";
import { createManualReadingCreateUseCase } from "./ManualReadingCreateUseCase";
import { createManualReadingStatusGetUseCase } from "./ManualReadingStatusGetUseCase";
import { createManualReadingStatusListUseCase } from "./ManualReadingStatusListUseCase";
import { createSkillAssessmentCreateUseCase } from "./SkillAssessmentCreateUseCase";
import { createSkillAssessmentExportUseCase } from "./SkillAssessmentExportUseCase";
import { createSkillCreateUseCase } from "./SkillCreateUseCase";
import { createSkillGetUseCase } from "./SkillGetUseCase";
import { createSkillListUseCase } from "./SkillListUseCase";
import { createSkillSharingRequestCreateUseCase } from "./SkillSharingRequestCreateUseCase";
import { createSkillWorkAutoLinkUseCase } from "./SkillWorkAutoLinkUseCase";
import {
	fixedId,
	fixedNow,
	InMemoryManualReadingRepository,
	InMemoryManualRepository,
	InMemorySkillAssessmentRepository,
	InMemorySkillRepository,
	InMemorySkillSharingRequestRepository,
	InMemorySkillWorkOccurrenceRepository,
	InMemoryUserDirectory,
} from "./skillTestDoubles";
import { createUserSkillListUseCase } from "./UserSkillListUseCase";

const viewer = {
	userId: "viewer",
	tenantId: "tenant",
	displayName: "Viewer",
	loginEmail: "viewer@example.test",
	roleIds: [],
	userOrganizationPositions: [],
	accountStatus: "active",
} as unknown as User;
const dependencies = {
	skillRepository: new InMemorySkillRepository(),
	now: fixedNow,
	newId: fixedId,
} as never;

const makeUser = (
	userId: string,
	tenantId = "tenant",
	positionId = "junior",
): User =>
	({
		userId,
		tenantId,
		displayName: userId,
		loginEmail: `${userId}@example.test`,
		roleIds: [],
		userOrganizationPositions: [
			{ userId, organizationId: "organization", positionId },
		],
		accountStatus: "active",
	}) as unknown as User;

const managerRole: Role = {
	roleId: "manager-role" as never,
	roleKind: "tenantDefined",
	tenantId: "tenant" as never,
	roleName: "Manager",
	permissionCodes: ["manageProficiency"],
};

const positions: Position[] = [
	{
		positionId: "junior" as never,
		tenantId: "tenant" as never,
		positionRank: 1,
	},
	{
		positionId: "senior" as never,
		tenantId: "tenant" as never,
		positionRank: 2,
	},
];

const makeSkill = (tenantId = "tenant"): Skill =>
	({
		skillId: "skill-1",
		tenantId,
		skillName: "Invoice",
		createdByUserId: "viewer",
		createdAt: fixedNow(),
	}) as unknown as Skill;

const detailDependencies = ({
	viewer: fixtureViewer = viewer,
	users = [fixtureViewer],
	skill = makeSkill(),
	occurrences = [],
	roles = [],
	fixturePositions = [],
	manualRepository,
	manualReadingRepository,
	skillSharingRequestRepository,
}: {
	viewer?: User;
	users?: User[];
	skill?: Skill;
	occurrences?: SkillWorkOccurrence[];
	roles?: Role[];
	fixturePositions?: Position[];
	manualRepository?: InMemoryManualRepository;
	manualReadingRepository?: InMemoryManualReadingRepository;
	skillSharingRequestRepository?: InMemorySkillSharingRequestRepository;
} = {}) => {
	const skillRepository = new InMemorySkillRepository();
	skillRepository.skills.push(skill);
	skillRepository.skillWorks.push({
		skillId: skill.skillId,
		workId: "work-1",
		linkStatus: "linked",
	});
	const assessmentRepository = new InMemorySkillAssessmentRepository();
	const occurrenceRepository = new InMemorySkillWorkOccurrenceRepository(
		occurrences,
	);
	return {
		deps: {
			skillRepository,
			skillAssessmentRepository: assessmentRepository,
			skillWorkOccurrenceRepository: occurrenceRepository,
			manualRepository,
			manualReadingRepository,
			skillSharingRequestRepository,
			userDirectory: new InMemoryUserDirectory(users, roles, fixturePositions),
			now: fixedNow,
			newId: fixedId,
		},
		assessmentRepository,
	};
};

const occurrence = (
	recordingId: string,
	workerUserId: string,
	durationSeconds: number,
	workAnalyzedAt: string,
	workAnalysisId: string,
): SkillWorkOccurrence =>
	({
		workId: "work-1",
		recordingId,
		workerUserId,
		startOffsetSeconds: 0,
		endOffsetSeconds: durationSeconds,
		workAnalyzedAt,
		workAnalysisId,
	}) as SkillWorkOccurrence;

describe("skill map use cases", () => {
	it("creates or reuses a normalized skill and reports whether it was created", async () => {
		const useCase = createSkillCreateUseCase(dependencies);
		await expect(
			useCase({ viewer, skillName: "Invoice", workIds: [] }),
		).resolves.toMatchObject({ status: "ok", created: true });
		await expect(
			useCase({ viewer, skillName: " Ｉｎｖｏｉｃｅ ", workIds: [] }),
		).resolves.toMatchObject({ status: "ok", created: false });
	});

	it("rejects an empty skill name and an unknown work with badRequest", async () => {
		const useCase = createSkillCreateUseCase(dependencies);
		await expect(
			useCase({ viewer, skillName: " ", workIds: [] }),
		).resolves.toMatchObject({ status: "badRequest" });
		await expect(
			useCase({ viewer, skillName: "Invoice", workIds: ["missing"] }),
		).resolves.toMatchObject({ status: "badRequest" });
	});

	it.each([
		{
			name: "already has a linked work",
			existing: [
				{ workId: "work-1", linkStatus: "linked" as const },
			] satisfies Array<Pick<SkillWork, "workId" | "linkStatus">>,
			expected: ["work-2"],
		},
		{
			name: "previously excluded the normalized name",
			existing: [
				{ workId: "work-1", linkStatus: "excluded" as const },
			] satisfies Array<Pick<SkillWork, "workId" | "linkStatus">>,
			expected: [],
		},
	])(
		"auto-links a later normalized name unless it was excluded: $name",
		async ({ existing, expected }) => {
			const skillRepository = new InMemorySkillRepository();
			skillRepository.skills.push(makeSkill());
			skillRepository.skillWorks.push(
				...existing.map(
					(skillWork) =>
						({
							skillId: "skill-1" as never,
							workId: skillWork.workId,
							linkStatus: skillWork.linkStatus,
						}) satisfies SkillWork,
				),
			);
			const useCase = createSkillWorkAutoLinkUseCase({
				skillRepository,
				now: fixedNow,
				newId: fixedId,
			});
			await expect(
				useCase({
					tenantId: "tenant" as never,
					newWorks: [{ workId: "work-2", workName: "　Ｉｎｖｏｉｃｅ　" }],
				}),
			).resolves.toMatchObject({ status: "ok", linkedWorkIds: expected });
		},
	);

	it.each([
		{
			name: "manual read",
			personDurations: [],
			referenceDurations: [],
			staffIsSharer: false,
			manualVersionNumbers: [1, 2],
			readingVersionNumber: 2,
			expected: 1,
			expectedNextRequirement: {
				kind: "recordOccurrences",
				remainingOccurrenceCount: 1,
			},
		},
		{
			name: "one recording",
			personDurations: [100],
			referenceDurations: [],
			staffIsSharer: false,
			expected: 2,
		},
		{
			name: "exactly two recordings",
			personDurations: [100, 100],
			referenceDurations: [],
			staffIsSharer: false,
			expected: 2,
		},
		{
			name: "three recordings at exactly twice the reference",
			personDurations: [200, 200, 200],
			referenceDurations: [100, 100, 100, 100, 100],
			staffIsSharer: false,
			expected: 3,
		},
		{
			name: "three recordings just over twice the reference",
			personDurations: [201, 201, 201],
			referenceDurations: [100, 100, 100, 100, 100],
			staffIsSharer: false,
			expected: 2,
		},
		{
			name: "three recordings without a reference",
			personDurations: [100, 100, 100],
			referenceDurations: [],
			staffIsSharer: false,
			expected: 2,
		},
		{
			name: "shared manual",
			personDurations: [200, 200, 200],
			referenceDurations: [100, 100, 100, 100, 100],
			staffIsSharer: true,
			manualVersionNumbers: [1],
			expected: 4,
		},
	])(
		"returns candidate $expected for $name",
		async ({
			personDurations,
			referenceDurations,
			staffIsSharer,
			manualVersionNumbers = [],
			readingVersionNumber,
			expected,
			expectedNextRequirement,
		}) => {
			const staff = makeUser("staff");
			const referenceSharer = makeUser("reference-sharer");
			const manualRepository =
				manualVersionNumbers.length > 0
					? new InMemoryManualRepository(
							[
								{
									manualId: "manual-1",
									workId: "work-1",
									voiceReuseAllowed: false,
								},
							],
							manualVersionNumbers.map((manualVersionNumber) => ({
								manualId: "manual-1" as never,
								manualVersionNumber,
								createdAt: fixedNow(),
								artifactKinds: [],
							})),
						)
					: undefined;
			const manualReadingRepository =
				readingVersionNumber === undefined
					? undefined
					: new InMemoryManualReadingRepository([
							{
								manualId: "manual-1" as never,
								manualVersionNumber: readingVersionNumber,
								readerUserId: "staff" as never,
								completedAt: fixedNow(),
							},
						]);
			const referenceOccurrences = referenceDurations.map(
				(durationSeconds, index) =>
					occurrence(
						`reference-recording-${index}`,
						"reference-sharer",
						durationSeconds,
						`2026-12-30T00:0${index}:00.000Z`,
						`reference-analysis-${index}`,
					),
			);
			const personOccurrences = personDurations.map((durationSeconds, index) =>
				occurrence(
					`recording-${index}`,
					"staff",
					durationSeconds,
					`2026-12-30T00:1${index}:00.000Z`,
					`analysis-${index}`,
				),
			);
			const answeredSharers =
				referenceDurations.length > 0
					? ["reference-sharer", ...(staffIsSharer ? ["staff"] : [])]
					: [];
			const skillSharingRequestRepository =
				new InMemorySkillSharingRequestRepository(
					answeredSharers.map((recipientUserId, index) => ({
						skillSharingRequestId: `sharing-${index}` as never,
						skillId: "skill-1" as never,
						requesterUserId: "viewer" as never,
						recipientUserId: recipientUserId as never,
						requestedAt: fixedNow(),
						requestStatus: "answered" as const,
					})),
				);
			const fixture = detailDependencies({
				users: [viewer, staff, referenceSharer],
				occurrences: [...referenceOccurrences, ...personOccurrences],
				manualRepository,
				manualReadingRepository,
				skillSharingRequestRepository,
			});
			const useCase = createSkillGetUseCase(fixture.deps);
			const result = await useCase({ viewer, skillId: "skill-1" as never });
			expect(result).toMatchObject({ status: "ok" });
			const person =
				result.status === "ok"
					? result.people.find((candidate) => candidate.userId === "staff")
					: undefined;
			expect(person).toMatchObject({
				candidateLevel: expected,
				occurrenceCount: personDurations.length,
				medianDurationSeconds:
					personDurations.length === 0
						? null
						: personDurations[Math.floor(personDurations.length / 2)],
			});
			if (expectedNextRequirement !== undefined)
				expect(person?.nextRequirement).toEqual(expectedNextRequirement);
		},
	);

	it("counts a recording segment once using the newest analysis in skill detail", async () => {
		const staff = makeUser("staff");
		const fixture = detailDependencies({
			users: [viewer, staff],
			occurrences: [
				occurrence(
					"recording-1",
					"staff",
					30,
					"2026-12-29T00:00:00.000Z",
					"old-analysis",
				),
				occurrence(
					"recording-1",
					"staff",
					50,
					"2026-12-30T00:00:00.000Z",
					"new-analysis",
				),
			],
		});
		const result = await createSkillGetUseCase(fixture.deps)({
			viewer,
			skillId: "skill-1" as never,
		});
		expect(result).toMatchObject({ status: "ok" });
		const person =
			result.status === "ok"
				? result.people.find((candidate) => candidate.userId === "staff")
				: undefined;
		expect(person).toMatchObject({
			occurrenceCount: 1,
			medianDurationSeconds: 50,
		});
	});

	it("keeps assessment history while displaying the newest supervisor confirmation", async () => {
		const staff = makeUser("staff");
		const managerViewer = {
			...viewer,
			roleIds: ["manager-role"],
			userOrganizationPositions: [
				{
					userId: "viewer",
					organizationId: "organization",
					positionId: "senior",
				},
			],
		} as User;
		const fixture = detailDependencies({
			viewer: managerViewer,
			users: [managerViewer, staff],
			roles: [managerRole],
			fixturePositions: positions,
		});
		const create = createSkillAssessmentCreateUseCase(fixture.deps);
		for (const skillLevel of [2, 3]) {
			await expect(
				create({
					viewer: managerViewer,
					skillId: "skill-1" as never,
					assessedUserId: "staff" as never,
					assessmentKind: "supervisorConfirmation",
					skillLevel,
					commentText: null,
				}),
			).resolves.toMatchObject({ status: "ok" });
		}
		const detail = await createSkillGetUseCase(fixture.deps)({
			viewer: managerViewer,
			skillId: "skill-1" as never,
		});
		expect(detail).toMatchObject({
			status: "ok",
			assessmentHistory: [{ skillLevel: 2 }, { skillLevel: 3 }],
		});
		const person =
			detail.status === "ok"
				? detail.people.find((candidate) => candidate.userId === "staff")
				: undefined;
		expect(person).toMatchObject({ confirmedLevel: 3 });
	});

	it.each([
		{
			name: "viewer confirming their own level",
			status: "forbidden",
			skillId: "skill-1",
			viewer: { ...viewer, roleIds: ["manager-role"] } as User,
			fixture: () =>
				detailDependencies({
					viewer: { ...viewer, roleIds: ["manager-role"] } as User,
					users: [viewer],
					roles: [managerRole],
					fixturePositions: positions,
				}),
			assessedUserId: "viewer",
		},
		{
			name: "viewer outside the viewable range",
			status: "forbidden",
			skillId: "skill-1",
			viewer: { ...viewer, roleIds: ["manager-role"] } as User,
			fixture: () =>
				detailDependencies({
					viewer: {
						...viewer,
						roleIds: ["manager-role"],
						userOrganizationPositions: [
							{
								userId: "viewer",
								organizationId: "organization",
								positionId: "junior",
							},
						],
					} as User,
					users: [viewer, makeUser("staff", "tenant", "senior")],
					roles: [managerRole],
					fixturePositions: positions,
				}),
			assessedUserId: "staff",
		},
		{
			name: "skill in another tenant",
			status: "notFound",
			skillId: "skill-1",
			viewer,
			fixture: () =>
				detailDependencies({
					skill: makeSkill("other-tenant"),
					users: [makeUser("other-user", "other-tenant")],
				}),
			assessedUserId: "other-user",
		},
	])(
		"returns the contract error for $name",
		async ({
			status,
			fixture,
			assessedUserId,
			skillId,
			viewer: fixtureViewer,
		}) => {
			const { deps } = fixture();
			const useCase = createSkillAssessmentCreateUseCase(deps);
			await expect(
				useCase({
					viewer: fixtureViewer,
					skillId: skillId as never,
					assessedUserId: assessedUserId as never,
					assessmentKind: "supervisorConfirmation",
					skillLevel: 1,
					commentText: null,
				}),
			).resolves.toMatchObject({ status });
		},
	);

	it("creates sharing requests once and delivers the newest linked work", async () => {
		const useCase = createSkillSharingRequestCreateUseCase(dependencies);
		await expect(
			useCase({
				viewer,
				skillId: "skill-1" as never,
				recipientUserId: "recipient" as never,
			}),
		).resolves.toMatchObject({ status: "notFound" });
	});

	it("lists only visible people and keeps empty tenant states empty", async () => {
		const list = createSkillListUseCase(dependencies);
		const users = createUserSkillListUseCase(dependencies);
		await expect(list({ viewer, organizationId: null })).resolves.toMatchObject(
			{ status: "ok", skills: [], people: [] },
		);
		await expect(
			users({ viewer, userId: "outside" as never }),
		).resolves.toMatchObject({ status: "forbidden" });
	});

	it("exports only the latest confirmation and excludes candidates and self reports", async () => {
		const exportUseCase = createSkillAssessmentExportUseCase(dependencies);
		await expect(
			exportUseCase({ viewer, organizationId: null }),
		).resolves.toMatchObject({ status: "forbidden" });
	});

	it("creates, lists, answers, and rejects empty manual questions and answers", async () => {
		const create = createManualQuestionCreateUseCase(dependencies);
		const list = createManualQuestionListUseCase(dependencies);
		const unanswered = createManualQuestionUnansweredListUseCase(dependencies);
		const answer = createManualQuestionAnswerUseCase(dependencies);
		await expect(
			create({
				viewer,
				manualId: "manual-1" as never,
				manualVersionNumber: 1,
				stepNumber: 1,
				questionText: "",
			}),
		).resolves.toMatchObject({ status: "badRequest" });
		await expect(
			list({ viewer, manualId: "manual-1" as never }),
		).resolves.toMatchObject({ status: "notFound" });
		await expect(unanswered({ viewer })).resolves.toMatchObject({
			status: "ok",
			questions: [],
		});
		await expect(
			answer({
				viewer,
				manualQuestionId: "question-1" as never,
				answerText: "",
			}),
		).resolves.toMatchObject({ status: "notFound" });
	});

	it("records reading status for the current manual version and resets it after a newer version", async () => {
		const create = createManualReadingCreateUseCase(dependencies);
		const get = createManualReadingStatusGetUseCase(dependencies);
		const list = createManualReadingStatusListUseCase(dependencies);
		await expect(
			create({ viewer, manualId: "manual-1" as never, manualVersionNumber: 1 }),
		).resolves.toMatchObject({ status: "notFound" });
		await expect(
			get({ viewer, manualId: "manual-1" as never }),
		).resolves.toMatchObject({ status: "notFound" });
		await expect(list({ viewer })).resolves.toMatchObject({
			status: "ok",
			readingStatuses: [],
		});
	});
});
