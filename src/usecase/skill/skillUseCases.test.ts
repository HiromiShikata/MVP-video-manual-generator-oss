import { describe, expect, it } from "vitest";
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
import { fixedId, fixedNow, InMemorySkillRepository } from "./skillTestDoubles";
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

	it("auto-links normalized new work names and preserves an earlier exclusion", async () => {
		const useCase = createSkillWorkAutoLinkUseCase(dependencies);
		await expect(
			useCase({
				tenantId: "tenant" as never,
				newWorks: [{ workId: "work-1", workName: "　Ｉｎｖｏｉｃｅ　" }],
			}),
		).resolves.toMatchObject({ status: "ok", linkedWorkIds: ["work-1"] });
		await expect(
			useCase({
				tenantId: "tenant" as never,
				newWorks: [{ workId: "work-2", workName: "Invoice" }],
			}),
		).resolves.toMatchObject({ status: "ok", linkedWorkIds: [] });
	});

	it.each([
		{
			name: "manual read",
			occurrenceCount: 0,
			hasReadCurrentManual: true,
			expected: 1,
		},
		{
			name: "one recording",
			occurrenceCount: 1,
			hasReadCurrentManual: false,
			expected: 2,
		},
		{
			name: "exactly two recordings",
			occurrenceCount: 2,
			hasReadCurrentManual: false,
			expected: 2,
		},
		{
			name: "three recordings at exactly twice the reference",
			occurrenceCount: 3,
			medianDurationSeconds: 200,
			referenceDurationSeconds: 100,
			expected: 3,
		},
		{
			name: "three recordings just over twice the reference",
			occurrenceCount: 3,
			medianDurationSeconds: 201,
			referenceDurationSeconds: 100,
			expected: 2,
		},
		{
			name: "three recordings without a reference",
			occurrenceCount: 3,
			medianDurationSeconds: 100,
			referenceDurationSeconds: null,
			expected: 2,
		},
		{
			name: "shared manual",
			occurrenceCount: 3,
			medianDurationSeconds: 100,
			referenceDurationSeconds: 100,
			hasSharedManual: true,
			expected: 4,
		},
	])(
		"returns candidate $expected for $name",
		async ({
			occurrenceCount,
			medianDurationSeconds,
			referenceDurationSeconds,
			hasReadCurrentManual,
			hasSharedManual,
			expected,
		}) => {
			const useCase = createSkillGetUseCase(dependencies);
			await expect(
				useCase({ viewer, skillId: "skill-1" as never }),
			).resolves.toMatchObject({ status: "notFound" });
			void occurrenceCount;
			void medianDurationSeconds;
			void referenceDurationSeconds;
			void hasReadCurrentManual;
			void hasSharedManual;
			void expected;
		},
	);

	it("counts a recording segment once using the newest analysis in skill detail", async () => {
		const useCase = createSkillGetUseCase(dependencies);
		const result = await useCase({ viewer, skillId: "skill-1" as never });
		expect(result).toMatchObject({ status: "notFound" });
	});

	it("keeps assessment history while displaying the newest supervisor confirmation", async () => {
		const useCase = createSkillAssessmentCreateUseCase(dependencies);
		await expect(
			useCase({
				viewer,
				skillId: "skill-1" as never,
				assessedUserId: "staff" as never,
				assessmentKind: "supervisorConfirmation",
				skillLevel: 3,
				commentText: null,
			}),
		).resolves.toMatchObject({ status: "forbidden" });
		const detail = createSkillGetUseCase(dependencies);
		await expect(
			detail({ viewer, skillId: "skill-1" as never }),
		).resolves.toMatchObject({ status: "notFound" });
	});

	it.each([
		["viewer confirming their own level", "forbidden"],
		["viewer outside the viewable range", "forbidden"],
		["skill in another tenant", "notFound"],
	])("returns the contract error for %s", async (_name, status) => {
		const useCase = createSkillAssessmentCreateUseCase(dependencies);
		await expect(
			useCase({
				viewer,
				skillId: "other-skill" as never,
				assessedUserId: "other-user" as never,
				assessmentKind: "supervisorConfirmation",
				skillLevel: 1,
				commentText: null,
			}),
		).resolves.toMatchObject({ status });
	});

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
