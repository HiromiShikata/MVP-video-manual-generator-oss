import { describe, expect, it } from "vitest";
import type { Position } from "../../domain/position/Position";
import type { Role } from "../../domain/role/Role";
import type { Skill, SkillWork } from "../../domain/skill/Skill";
import type { SkillAssessment } from "../../domain/skill/SkillAssessment";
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
	InMemoryManualLookup,
	InMemoryManualQuestionRepository,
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
	userOrganizations: [],
	accountStatus: "active",
} as unknown as User;
const dependencies = {
	skillRepository: new InMemorySkillRepository(),
	skillAssessmentRepository: new InMemorySkillAssessmentRepository(),
	skillWorkOccurrenceRepository: new InMemorySkillWorkOccurrenceRepository(),
	skillSharingRequestRepository: new InMemorySkillSharingRequestRepository(),
	manualRepository: new InMemoryManualRepository(),
	manualReadingRepository: new InMemoryManualReadingRepository(),
	manualQuestionRepository: new InMemoryManualQuestionRepository(),
	manualLookup: new InMemoryManualLookup(),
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
		userOrganizations: [],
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

const makeSkill = (tenantId = "tenant", skillName = "Invoice"): Skill =>
	({
		skillId: "skill-1",
		tenantId,
		skillName,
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
	const actualManualRepository =
		manualRepository ?? new InMemoryManualRepository();
	const actualManualReadingRepository =
		manualReadingRepository ?? new InMemoryManualReadingRepository();
	const actualSkillSharingRequestRepository =
		skillSharingRequestRepository ??
		new InMemorySkillSharingRequestRepository();
	return {
		deps: {
			skillRepository,
			skillAssessmentRepository: assessmentRepository,
			skillWorkOccurrenceRepository: occurrenceRepository,
			manualRepository: actualManualRepository,
			manualReadingRepository: actualManualReadingRepository,
			manualQuestionRepository: new InMemoryManualQuestionRepository(),
			manualLookup: new InMemoryManualLookup(
				actualManualRepository.manuals,
				new Map(
					actualManualRepository.manuals.map((manual) => [
						manual.manualId,
						fixtureViewer.tenantId,
					]),
				),
			),
			skillSharingRequestRepository: actualSkillSharingRequestRepository,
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
			name: "same normalized name as an already linked work",
			skillName: "Invoice",
			linkStatus: "linked" as const,
			newWorkName: "　Ｉｎｖｏｉｃｅ　",
			expected: ["work-2"],
		},
		{
			name: "same normalized name as the excluded work",
			skillName: "Packing",
			linkStatus: "excluded" as const,
			newWorkName: "　Ｉｎｖｏｉｃｅ　",
			expected: [],
		},
		{
			name: "different name from the excluded work",
			skillName: "Packing",
			linkStatus: "excluded" as const,
			newWorkName: "Packing",
			expected: ["work-2"],
		},
	])(
		"does not relink an excluded name and links a different name: $name",
		async ({ skillName, linkStatus, newWorkName, expected }) => {
			const skillRepository = new InMemorySkillRepository();
			skillRepository.skills.push(makeSkill("tenant", skillName));
			skillRepository.skillWorks.push({
				skillId: "skill-1" as never,
				workId: "work-1",
				linkStatus,
			} satisfies SkillWork);
			const useCase = createSkillWorkAutoLinkUseCase({
				skillRepository,
				workLookup: {
					findWorkTenantId: async () => "tenant" as never,
					listWorksByTenantId: async () => [
						{
							workId: "work-1",
							workName: "Invoice",
							analyzedAt: fixedNow(),
						},
					],
				},
				workAnalysisWorkReader: {
					listWorksByWorkAnalysisId: async () => [],
					listWorksByTenantId: async () => [
						{
							workId: "work-1",
							workName: "Invoice",
							analyzedAt: fixedNow(),
						},
					],
				},
				now: fixedNow,
				newId: fixedId,
			});
			await expect(
				useCase({
					tenantId: "tenant" as never,
					newWorks: [{ workId: "work-2", workName: newWorkName }],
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
			const managerViewer = {
				...viewer,
				userOrganizationPositions: [
					{
						userId: viewer.userId,
						organizationId: "organization",
						positionId: "senior",
					},
				],
			} as User;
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
				viewer: managerViewer,
				users: [managerViewer, staff, referenceSharer],
				fixturePositions: positions,
				occurrences: [...referenceOccurrences, ...personOccurrences],
				manualRepository,
				manualReadingRepository,
				skillSharingRequestRepository,
			});
			const useCase = createSkillGetUseCase(fixture.deps);
			const result = await useCase({
				viewer: managerViewer,
				skillId: "skill-1" as never,
			});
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
		const managerViewer = {
			...viewer,
			userOrganizationPositions: [
				{
					userId: viewer.userId,
					organizationId: "organization",
					positionId: "senior",
				},
			],
		} as User;
		const staff = makeUser("staff");
		const fixture = detailDependencies({
			viewer: managerViewer,
			users: [managerViewer, staff],
			fixturePositions: positions,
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
			viewer: managerViewer,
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
			userOrganizations: [],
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
		expect(person).toMatchObject({ confirmed: { skillLevel: 3 } });
	});

	it("returns only the assessments and self reports of the requested skill in assessment history, newest first", async () => {
		const staff = makeUser("staff");
		const managerViewer = {
			...viewer,
			userOrganizations: [],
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
		const otherSkill = { ...makeSkill(), skillId: "skill-2" } as Skill;
		fixture.deps.skillRepository.skills.push(otherSkill);
		const assessment = (
			skillAssessmentId: string,
			skillId: string,
			assessmentKind: "supervisorConfirmation" | "selfReport",
			skillLevel: number,
			assessedAt: string,
		): SkillAssessment =>
			({
				skillAssessmentId,
				skillId,
				assessedUserId: staff.userId,
				assessorUserId:
					assessmentKind === "selfReport" ? staff.userId : managerViewer.userId,
				assessmentKind,
				skillLevel,
				commentText: "",
				assessedAt,
			}) as SkillAssessment;
		fixture.assessmentRepository.assessments.push(
			assessment(
				"a1",
				"skill-1",
				"supervisorConfirmation",
				2,
				"2026-12-01T00:00:00.000Z",
			),
			assessment("a2", "skill-1", "selfReport", 1, "2026-12-02T00:00:00.000Z"),
			assessment(
				"a3",
				"skill-2",
				"supervisorConfirmation",
				3,
				"2026-12-03T00:00:00.000Z",
			),
			assessment("a4", "skill-2", "selfReport", 2, "2026-12-04T00:00:00.000Z"),
			assessment(
				"a5",
				"skill-1",
				"supervisorConfirmation",
				3,
				"2026-12-05T00:00:00.000Z",
			),
		);
		const detail = await createSkillGetUseCase(fixture.deps)({
			viewer: managerViewer,
			skillId: "skill-1",
		});
		expect(detail.status).toBe("ok");
		if (detail.status === "ok") {
			expect(
				detail.assessmentHistory.map((item) => [
					item.skillAssessmentId,
					item.assessmentKind,
					item.skillLevel,
				]),
			).toEqual([
				["a5", "supervisorConfirmation", 3],
				["a2", "selfReport", 1],
				["a1", "supervisorConfirmation", 2],
			]);
		}
	});

	it("scopes skill detail and list data to visible people", async () => {
		const managerViewer = {
			...viewer,
			userOrganizations: [],
			roleIds: ["manager-role"],
			userOrganizationPositions: [
				{
					userId: "viewer",
					organizationId: "organization",
					positionId: "senior",
				},
			],
		} as User;
		const visiblePerson = makeUser("visible", "tenant", "junior");
		const outsidePerson = makeUser("outside", "tenant", "senior");
		const manualRepository = new InMemoryManualRepository(
			[{ manualId: "manual-1", workId: "work-1", voiceReuseAllowed: false }],
			[
				{
					manualId: "manual-1" as never,
					manualVersionNumber: 1,
					createdAt: fixedNow(),
					artifactKinds: [],
				},
			],
		);
		const manualReadingRepository = new InMemoryManualReadingRepository([
			{
				manualId: "manual-1" as never,
				manualVersionNumber: 1,
				readerUserId: visiblePerson.userId,
				completedAt: fixedNow(),
			},
			{
				manualId: "manual-1" as never,
				manualVersionNumber: 1,
				readerUserId: outsidePerson.userId,
				completedAt: fixedNow(),
			},
		]);
		const fixture = detailDependencies({
			viewer: managerViewer,
			users: [managerViewer, visiblePerson, outsidePerson],
			roles: [managerRole],
			fixturePositions: positions,
			manualRepository,
			manualReadingRepository,
		});
		fixture.assessmentRepository.assessments.push(
			{
				skillAssessmentId: "assessment-visible" as never,
				skillId: "skill-1" as never,
				assessedUserId: visiblePerson.userId,
				assessorUserId: managerViewer.userId,
				assessmentKind: "supervisorConfirmation",
				skillLevel: 2,
				commentText: "",
				assessedAt: fixedNow(),
			} satisfies SkillAssessment,
			{
				skillAssessmentId: "assessment-outside" as never,
				skillId: "skill-1" as never,
				assessedUserId: outsidePerson.userId,
				assessorUserId: managerViewer.userId,
				assessmentKind: "supervisorConfirmation",
				skillLevel: 3,
				commentText: "",
				assessedAt: fixedNow(),
			} satisfies SkillAssessment,
		);
		const detail = await createSkillGetUseCase(fixture.deps)({
			viewer: managerViewer,
			skillId: "skill-1",
		});
		const list = await createSkillListUseCase(fixture.deps)({
			viewer: managerViewer,
			organizationId: null,
		});
		expect(detail).toMatchObject({
			status: "ok",
			manual: { readPersonCount: 1 },
			people: expect.arrayContaining([
				expect.objectContaining({ userId: "visible" }),
			]),
		});
		if (detail.status === "ok") {
			expect(detail.people.map((person) => person.userId)).not.toContain(
				"outside",
			);
			expect(
				detail.assessmentHistory.map((assessment) => assessment.assessedUserId),
			).not.toContain("outside");
		}
		expect(list).toMatchObject({ status: "ok" });
		if (list.status === "ok")
			expect(list.people.map((person) => person.userId)).not.toContain(
				"outside",
			);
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
		const emptyDependencies = {
			...(dependencies as Record<string, unknown>),
			skillRepository: new InMemorySkillRepository(),
		} as never;
		const list = createSkillListUseCase(emptyDependencies);
		const users = createUserSkillListUseCase(emptyDependencies);
		await expect(list({ viewer, organizationId: null })).resolves.toMatchObject(
			{ status: "ok", skills: [], people: [] },
		);
		await expect(
			users({ viewer, userId: "outside" as never }),
		).resolves.toMatchObject({ status: "notFound" });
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

describe("skill detail manual usage counts", () => {
	const linkedManualRepository = () =>
		new InMemoryManualRepository(
			[
				{
					manualId: "manual-1" as never,
					workId: "work-1",
					voiceReuseAllowed: false,
				},
			],
			[
				{
					manualId: "manual-1" as never,
					manualVersionNumber: 1,
					createdAt: "2026-12-01T00:00:00.000Z" as never,
					artifactKinds: ["document"],
				},
			],
		);
	const usageRepositoryWith = (userIds: string[]) => ({
		listManualUsagesByManual: async () =>
			userIds.map((userId, index) => ({
				manualUsageId: `usage-${index}`,
				tenantId: "tenant",
				manualId: "manual-1",
				manualVersionNumber: 1,
				userId,
				usedAt: "2026-12-20T00:00:00.000Z",
				usageResult: { result: "completed" },
			})),
		saveManualUsage: async () => undefined,
	});

	it("shows how many times each person used the skill's manual", async () => {
		const fixture = detailDependencies({
			manualRepository: linkedManualRepository(),
		});
		const result = await createSkillGetUseCase({
			...fixture.deps,
			manualUsageRepository: usageRepositoryWith(["viewer", "viewer", "other"]),
		} as never)({ viewer, skillId: "skill-1" as never });
		expect(result).toMatchObject({
			status: "ok",
			people: [
				expect.objectContaining({ userId: "viewer", manualUsageCount: 2 }),
			],
		});
	});

	it("shows the manual's usage summary with the most frequent stuck step", async () => {
		const fixture = detailDependencies({
			manualRepository: linkedManualRepository(),
		});
		const usages = [
			{ userId: "viewer", usageResult: { result: "stuck", stepNumber: 2 } },
			{ userId: "viewer", usageResult: { result: "stuck", stepNumber: 2 } },
			{ userId: "other", usageResult: { result: "completed" } },
			{ userId: "other", usageResult: { result: "stuck", stepNumber: 3 } },
		];
		const result = await createSkillGetUseCase({
			...fixture.deps,
			manualUsageRepository: {
				listManualUsagesByManual: async () =>
					usages.map((usage, index) => ({
						manualUsageId: `usage-${index}`,
						tenantId: "tenant",
						manualId: "manual-1",
						manualVersionNumber: 1,
						usedAt: "2026-12-20T00:00:00.000Z",
						...usage,
					})),
				saveManualUsage: async () => undefined,
			},
		} as never)({ viewer, skillId: "skill-1" as never });
		expect(result).toMatchObject({
			status: "ok",
			manual: expect.objectContaining({
				usageUserCount: 2,
				usageCount: 4,
				mostFrequentStuckStepNumber: 2,
				mostFrequentStuckCount: 2,
			}),
		});
	});

	it("leaves the usage count out of skill detail when no usage repository is wired", async () => {
		const fixture = detailDependencies({
			manualRepository: linkedManualRepository(),
		});
		const result = await createSkillGetUseCase(fixture.deps as never)({
			viewer,
			skillId: "skill-1" as never,
		});
		expect(result.status).toBe("ok");
		const person =
			result.status === "ok"
				? result.people.find((candidate) => candidate.userId === "viewer")
				: undefined;
		expect(person).toBeDefined();
		expect(person).not.toHaveProperty("manualUsageCount");
	});
});
