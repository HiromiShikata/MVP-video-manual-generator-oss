import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type {
	ManualId,
	ManualQuestionId,
	SkillAssessmentId,
	SkillId,
	SkillSharingRequestId,
	TenantId,
	UserId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { ManualQuestion } from "../../domain/skill/ManualQuestion";
import { normalizeNameForMatch } from "../../domain/skill/normalizeNameForMatch";
import type { Skill, SkillWork } from "../../domain/skill/Skill";
import type { SkillAssessment } from "../../domain/skill/SkillAssessment";
import type { SkillSharingRequest } from "../../domain/skill/SkillSharingRequest";
import { selectCountedSkillWorkOccurrences } from "../../domain/skill/skillOccurrences";
import type { User } from "../../domain/user/User";
import { createSkillCreateUseCase } from "../../usecase/skill/SkillCreateUseCase";
import { D1ManualQuestionRepository } from "./D1ManualQuestionRepository";
import { D1ManualReadingRepository } from "./D1ManualReadingRepository";
import { D1SkillAssessmentRepository } from "./D1SkillAssessmentRepository";
import type { D1SkillDatabase } from "./D1SkillDatabase";
import { D1SkillRepository } from "./D1SkillRepository";
import { D1SkillSharingRequestRepository } from "./D1SkillSharingRequestRepository";
import { D1SkillWorkOccurrenceRepository } from "./D1SkillWorkOccurrenceRepository";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-skill-integration-"));
const migrationsDirectory = join(process.cwd(), "migrations");
const migrationFiles = readdirSync(migrationsDirectory)
	.filter((fileName) => fileName.endsWith(".sql"))
	.sort();

type Proxy = PlatformProxy<{ DB: D1SkillDatabase }>;
let proxy: Proxy;
const tenantId = "tenant-skill-1" as TenantId;
const otherTenantId = "tenant-skill-2" as TenantId;
const userId = "user-skill-1" as UserId;
const otherUserId = "user-skill-2" as UserId;
const at = (value: string) => value as UtcIso8601;

const runSql = async (sql: string) => {
	const database = proxy.env.DB;
	if (database.batch === undefined)
		throw new Error("D1 batch is not available in the test database");
	const statements = sql
		.split(";")
		.map((part) => part.trim())
		.filter((part) => part.length > 0);
	for (const statement of statements.filter((part) => /^PRAGMA\b/i.test(part)))
		await database.prepare(statement).run();
	await database.batch(
		statements
			.filter((part) => !/^PRAGMA\b/i.test(part))
			.map((statement) => database.prepare(statement).bind()),
	);
};

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1SkillDatabase }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	await runSql(
		migrationFiles
			.map((migrationFile) =>
				readFileSync(join(migrationsDirectory, migrationFile), "utf8"),
			)
			.join(";"),
	);
	await runSql(`
		INSERT INTO tenants (tenant_id, tenant_name) VALUES ('${tenantId}', 'Tenant'), ('${otherTenantId}', 'Other');
		INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES
			('${userId}', '${tenantId}', 'User One', 'one@example.com', 'hash', 'active'),
			('${otherUserId}', '${tenantId}', 'User Two', 'two@example.com', 'hash', 'active');
		INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES ('manual-skill-1', 'work-manual-1', 0);
		INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES ('manual-skill-1', 1, '2026-01-01T00:00:00Z', '[]');
		INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES
			('analysis-old', '${tenantId}', '2026-01-10T00:00:00Z', 3),
			('analysis-new', '${tenantId}', '2026-02-10T00:00:00Z', 3),
			('analysis-other-tenant', '${otherTenantId}', '2026-02-10T00:00:00Z', 3);
		INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES
			('work-old', 'analysis-old', 'Invoice entry', 1, 60),
			('work-new', 'analysis-new', 'Invoice entry', 1, 60),
			('work-other', 'analysis-other-tenant', 'Invoice entry', 1, 60);
		INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES
			('work-old', 'recording-shared', '${userId}', 10, 40),
			('work-new', 'recording-shared', '${userId}', 10, 40),
			('work-new', 'recording-solo', '${otherUserId}', 0, 30),
			('work-other', 'recording-other-tenant', '${userId}', 0, 30);
	`);
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

const skillOf = (skillId: string, skillName: string): Skill => ({
	skillId: skillId as SkillId,
	tenantId,
	skillName,
	createdByUserId: userId,
	createdAt: at("2026-03-01T00:00:00Z"),
});

describe("D1SkillRepository against a local D1 database", () => {
	it("reuses a skill whose name has capital letters when the same name is typed again", async () => {
		const capitalTenantId = "tenant-skill-capital" as TenantId;
		await runSql(
			`INSERT INTO tenants (tenant_id, tenant_name) VALUES ('${capitalTenantId}', 'Capital')`,
		);
		const repository = new D1SkillRepository(proxy.env.DB);
		const existing = {
			...skillOf("skill-capital-existing", "Invoice Entry"),
			tenantId: capitalTenantId,
		};
		await repository.saveSkillWithWorks({
			tenantId: capitalTenantId,
			skill: existing,
			skillWorks: [],
		});
		const viewer = {
			userId,
			tenantId: capitalTenantId,
			accountStatus: "active",
		} as User;
		const useCase = createSkillCreateUseCase({
			skillRepository: repository,
			now: () => at("2026-03-02T00:00:00Z"),
			newId: () => "skill-capital-new",
		});

		await expect(
			useCase({ viewer, skillName: "Invoice Entry", workIds: [] }),
		).resolves.toEqual({
			status: "ok",
			skillId: existing.skillId,
			created: false,
		});
		await expect(
			useCase({ viewer, skillName: " Ｉｎｖｏｉｃｅ Entry　", workIds: [] }),
		).resolves.toEqual({
			status: "ok",
			skillId: existing.skillId,
			created: false,
		});
		await expect(
			useCase({ viewer, skillName: "INVOICE Entry", workIds: [] }),
		).resolves.toEqual({
			status: "ok",
			skillId: "skill-capital-new",
			created: true,
		});
	});

	it("saves a skill with its works and finds it by id and by normalized name", async () => {
		const repository = new D1SkillRepository(proxy.env.DB);
		const skill = skillOf("skill-1", "Ｉｎｖｏｉｃｅ entry");
		const skillWorks: SkillWork[] = [
			{ skillId: skill.skillId, workId: "work-old", linkStatus: "linked" },
			{ skillId: skill.skillId, workId: "work-new", linkStatus: "linked" },
		];
		await repository.saveSkillWithWorks({ tenantId, skill, skillWorks });

		expect(
			await repository.findSkillById({ tenantId, skillId: skill.skillId }),
		).toEqual(skill);
		expect(
			await repository.findSkillByNormalizedName({
				tenantId,
				normalizedSkillName: normalizeNameForMatch("Invoice entry"),
			}),
		).toEqual(skill);
		expect(
			await repository.listSkillWorks({ tenantId, skillId: skill.skillId }),
		).toEqual([skillWorks[1], skillWorks[0]]);
	});

	it("updates the link status of a work in place and lists skills of the tenant only", async () => {
		const repository = new D1SkillRepository(proxy.env.DB);
		await repository.saveSkillWorks({
			tenantId,
			skillWorks: [
				{
					skillId: "skill-1" as SkillId,
					workId: "work-old",
					linkStatus: "excluded",
				},
			],
		});
		expect(
			await repository.listSkillWorks({
				tenantId,
				skillId: "skill-1" as SkillId,
			}),
		).toContainEqual({
			skillId: "skill-1",
			workId: "work-old",
			linkStatus: "excluded",
		});
		expect(await repository.listSkills({ tenantId })).toHaveLength(1);
		expect(await repository.listSkills({ tenantId: otherTenantId })).toEqual(
			[],
		);
	});

	it.each([
		{
			name: "same name after NFKC normalization in the same tenant",
			tenant: tenantId,
			skillName: "Ｉｎｖｏｉｃｅ entry",
		},
	])("rejects a duplicate $name", async ({ tenant, skillName }) => {
		const repository = new D1SkillRepository(proxy.env.DB);
		await expect(
			repository.saveSkillWithWorks({
				tenantId: tenant,
				skill: { ...skillOf("skill-dup", skillName), tenantId: tenant },
				skillWorks: [],
			}),
		).rejects.toThrow();
	});

	it("does not find a skill of another tenant", async () => {
		const repository = new D1SkillRepository(proxy.env.DB);
		expect(
			await repository.findSkillById({
				tenantId: otherTenantId,
				skillId: "skill-1" as SkillId,
			}),
		).toBeNull();
	});
});

describe("D1SkillAssessmentRepository against a local D1 database", () => {
	it("appends assessments and lists them in assessment order", async () => {
		const repository = new D1SkillAssessmentRepository(proxy.env.DB);
		const confirmation: SkillAssessment = {
			skillAssessmentId: "assessment-2" as SkillAssessmentId,
			skillId: "skill-1" as SkillId,
			assessedUserId: userId,
			assessorUserId: otherUserId,
			assessmentKind: "supervisorConfirmation",
			skillLevel: 3,
			commentText: "Checked on the floor",
			assessedAt: at("2026-03-05T00:00:00Z"),
		};
		const selfReport: SkillAssessment = {
			...confirmation,
			skillAssessmentId: "assessment-1" as SkillAssessmentId,
			assessorUserId: userId,
			assessmentKind: "selfReport",
			skillLevel: 2,
			commentText: "",
			assessedAt: at("2026-03-04T00:00:00Z"),
		};
		await repository.appendSkillAssessment({
			tenantId,
			assessment: confirmation,
		});
		await repository.appendSkillAssessment({
			tenantId,
			assessment: selfReport,
		});

		expect(
			await repository.listSkillAssessments({
				tenantId,
				skillId: "skill-1" as SkillId,
			}),
		).toEqual([selfReport, confirmation]);
	});

	it.each([
		{ name: "level 0", skillLevel: 0 },
		{ name: "level 5", skillLevel: 5 },
	])("rejects $name at the database", async ({ skillLevel }) => {
		const repository = new D1SkillAssessmentRepository(proxy.env.DB);
		await expect(
			repository.appendSkillAssessment({
				tenantId,
				assessment: {
					skillAssessmentId:
						`assessment-bad-${skillLevel}` as SkillAssessmentId,
					skillId: "skill-1" as SkillId,
					assessedUserId: userId,
					assessorUserId: userId,
					assessmentKind: "selfReport",
					skillLevel: skillLevel as SkillAssessment["skillLevel"],
					commentText: "",
					assessedAt: at("2026-03-06T00:00:00Z"),
				},
			}),
		).rejects.toThrow();
	});
});

describe("D1ManualReadingRepository and D1ManualQuestionRepository against a local D1 database", () => {
	it("saves readings per manual version and rejects a reading of a missing version", async () => {
		const repository = new D1ManualReadingRepository(proxy.env.DB);
		const reading = {
			manualId: "manual-skill-1" as ManualId,
			manualVersionNumber: 1,
			readerUserId: userId,
			completedAt: at("2026-03-07T00:00:00Z"),
		};
		await repository.saveManualReading({ tenantId, reading });
		expect(
			await repository.listManualReadings({
				tenantId,
				manualId: reading.manualId,
			}),
		).toEqual([reading]);
		await expect(
			repository.saveManualReading({
				tenantId,
				reading: { ...reading, manualVersionNumber: 9 },
			}),
		).rejects.toThrow();
	});

	it("saves a question, records its answer on the same row, and lists unanswered questions", async () => {
		const repository = new D1ManualQuestionRepository(proxy.env.DB);
		const question: ManualQuestion = {
			manualQuestionId: "question-1" as ManualQuestionId,
			manualId: "manual-skill-1" as ManualId,
			manualVersionNumber: 1,
			stepNumber: 2,
			askedByUserId: otherUserId,
			questionText: "Which field?",
			askedAt: at("2026-03-08T00:00:00Z"),
			answer: null,
		};
		await repository.saveManualQuestion({ tenantId, question });
		expect(
			await repository.listUnansweredManualQuestions({ tenantId }),
		).toEqual([question]);

		const answered: ManualQuestion = {
			...question,
			answer: {
				answeredByUserId: userId,
				answerText: "The second one",
				answeredAt: at("2026-03-09T00:00:00Z"),
			},
		};
		await repository.saveManualQuestion({ tenantId, question: answered });

		expect(
			await repository.findManualQuestionById({
				tenantId,
				manualQuestionId: question.manualQuestionId,
			}),
		).toEqual(answered);
		expect(
			await repository.listUnansweredManualQuestions({ tenantId }),
		).toEqual([]);
		expect(
			await repository.listManualQuestions({
				tenantId,
				manualId: question.manualId,
			}),
		).toEqual([answered]);
	});
});

describe("D1SkillSharingRequestRepository against a local D1 database", () => {
	beforeAll(async () => {
		await runSql(`
			INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES
				('skill-simultaneous', '${tenantId}', 'simultaneous', 'Simultaneous', '${userId}', '2026-03-01T00:00:00Z');
		`);
	});
	const workSharingRequestOf = (workSharingRequestId: string) => ({
		workSharingRequestId,
		recipientUserId: otherUserId,
		workId: "work-old",
		deliveredAt: "2026-03-10T00:00:00Z",
		estimatedRequiredMinutes: 30,
		requestStatus: "unanswered" as const,
	});
	const skillSharingRequestOf = (
		skillSharingRequestId: string,
		skillId: string,
		requestedAt: string,
	): SkillSharingRequest => ({
		skillSharingRequestId: skillSharingRequestId as SkillSharingRequestId,
		skillId: skillId as SkillId,
		requesterUserId: userId,
		recipientUserId: otherUserId,
		requestedAt: at(requestedAt),
		requestStatus: "unanswered",
	});
	const countRows = async (sql: string) => {
		const row = await proxy.env.DB.prepare(sql)
			.bind()
			.first<{ count: number }>();
		return row?.count ?? 0;
	};

	it("stores the work sharing request with the skill sharing request, and reads the request as unanswered until its session ends", async () => {
		const repository = new D1SkillSharingRequestRepository(proxy.env.DB);
		const request = skillSharingRequestOf(
			"sharing-1",
			"skill-1",
			"2026-03-10T00:00:00Z",
		);
		expect(
			await repository.storeSkillSharingRequestWithWorkSharingRequest({
				tenantId,
				request,
				workSharingRequest: workSharingRequestOf("work-sharing-request-1"),
			}),
		).toEqual({ status: "created" });
		expect(
			await repository.listSkillSharingRequests({
				tenantId,
				filter: { recipientUserId: otherUserId, requestStatus: "unanswered" },
			}),
		).toEqual([request]);
		expect(
			await countRows(
				"SELECT COUNT(*) AS count FROM skill_sharing_requests WHERE skill_sharing_request_id = 'sharing-1' AND work_sharing_request_id = 'work-sharing-request-1'",
			),
		).toBe(1);

		await runSql(`
			INSERT INTO work_sharing_sessions (work_sharing_session_id, work_sharing_request_id, sharing_mode, sharing_method, started_at, ended_at)
			VALUES ('session-1', 'work-sharing-request-1', 'chat', 'chat', '2026-03-11T00:00:00Z', '2026-03-11T01:00:00Z');
		`);
		expect(
			await repository.findSkillSharingRequestById({
				tenantId,
				skillSharingRequestId: request.skillSharingRequestId,
			}),
		).toEqual({ ...request, requestStatus: "answered" });
		expect(
			await repository.listSkillSharingRequests({
				tenantId,
				filter: { skillId: request.skillId, requestStatus: "unanswered" },
			}),
		).toEqual([]);
	});

	it("rejects a second unanswered request for the same skill and recipient and stores nothing for it", async () => {
		const repository = new D1SkillSharingRequestRepository(proxy.env.DB);
		const workRowsBefore = await countRows(
			"SELECT COUNT(*) AS count FROM work_sharing_requests",
		);
		expect(
			await repository.storeSkillSharingRequestWithWorkSharingRequest({
				tenantId,
				request: skillSharingRequestOf(
					"sharing-2",
					"skill-1",
					"2026-03-12T00:00:00Z",
				),
				workSharingRequest: workSharingRequestOf("work-sharing-request-2"),
			}),
		).toEqual({ status: "created" });
		expect(
			await repository.storeSkillSharingRequestWithWorkSharingRequest({
				tenantId,
				request: skillSharingRequestOf(
					"sharing-3",
					"skill-1",
					"2026-03-12T00:00:01Z",
				),
				workSharingRequest: workSharingRequestOf("work-sharing-request-3"),
			}),
		).toEqual({ status: "duplicateUnansweredRequest" });
		expect(
			await countRows(
				"SELECT COUNT(*) AS count FROM work_sharing_requests WHERE work_sharing_request_id = 'work-sharing-request-3'",
			),
		).toBe(0);
		expect(
			await countRows("SELECT COUNT(*) AS count FROM work_sharing_requests"),
		).toBe(workRowsBefore + 1);
	});

	it("lets exactly one of two requests sent at the same time through", async () => {
		const repository = new D1SkillSharingRequestRepository(proxy.env.DB);
		const results = await Promise.all(
			["sharing-4", "sharing-5"].map((skillSharingRequestId, index) =>
				repository.storeSkillSharingRequestWithWorkSharingRequest({
					tenantId,
					request: skillSharingRequestOf(
						skillSharingRequestId,
						"skill-simultaneous",
						`2026-03-13T00:00:0${index}Z`,
					),
					workSharingRequest: workSharingRequestOf(
						`work-sharing-request-simultaneous-${index}`,
					),
				}),
			),
		);
		expect(results.map((result) => result.status).sort()).toEqual([
			"created",
			"duplicateUnansweredRequest",
		]);
		expect(
			await countRows(
				"SELECT COUNT(*) AS count FROM skill_sharing_requests WHERE skill_id = 'skill-simultaneous'",
			),
		).toBe(1);
	});
});

describe("skill-map reads against a local D1 database", () => {
	beforeAll(async () => {
		await runSql(`
			INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES
				('work-status-1', 'analysis-old', 'Payroll check', 1, 60),
				('work-manual-1', 'analysis-old', 'Excluded check', 1, 60);
			INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES ('manual-status-1', 'work-status-1', 0);
			INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES
				('manual-status-1', 1, '2026-01-01T00:00:00Z', '[]'),
				('manual-status-1', 2, '2026-02-01T00:00:00Z', '[]');
			INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES ('manual-status-other-tenant', 'work-other', 0);
			INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES ('manual-status-other-tenant', 1, '2026-01-01T00:00:00Z', '[]');
			INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES
				('${tenantId}', 'manual-status-1', 1, '${userId}', '2026-01-02T00:00:00Z');
			INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES
				('user-assess-1', '${tenantId}', 'Assessed Person', 'assessed@example.com', 'hash', 'active');
			INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES
				('skill-questions', '${tenantId}', 'payroll', 'Payroll', '${userId}', '2026-03-01T00:00:00Z'),
				('skill-assess-2', '${tenantId}', 'filing', 'Filing', '${userId}', '2026-03-01T00:00:00Z');
			INSERT INTO skill_works (skill_id, tenant_id, work_id, link_status) VALUES
				('skill-questions', '${tenantId}', 'work-status-1', 'linked'),
				('skill-questions', '${tenantId}', 'work-manual-1', 'excluded');
			INSERT INTO manual_questions (manual_question_id, tenant_id, manual_id, manual_version_number, step_number, asked_by_user_id, question_text, asked_at) VALUES
				('question-count-1', '${tenantId}', 'manual-status-1', 1, 1, '${userId}', 'Which field?', '2026-03-02T00:00:00Z'),
				('question-count-2', '${tenantId}', 'manual-status-1', 2, 1, '${userId}', 'Which account?', '2026-03-03T00:00:00Z'),
				('question-count-3', '${tenantId}', 'manual-status-1', 2, 2, '${otherUserId}', 'Which date?', '2026-03-04T00:00:00Z'),
				('question-count-4', '${tenantId}', 'manual-skill-1', 1, 1, '${userId}', 'Excluded work?', '2026-03-04T00:00:00Z');
			INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES
				('assessment-read-1', '${tenantId}', 'skill-questions', 'user-assess-1', '${userId}', 'selfReport', 2, '', '2026-03-05T00:00:00Z'),
				('assessment-read-2', '${tenantId}', 'skill-assess-2', 'user-assess-1', '${userId}', 'supervisorConfirmation', 3, '', '2026-03-06T00:00:00Z'),
				('assessment-read-3', '${tenantId}', 'skill-assess-2', '${userId}', '${userId}', 'selfReport', 1, '', '2026-03-06T00:00:00Z');
		`);
	});

	it("lists the reading status of every manual of the tenant for one reader, read only for the current version", async () => {
		const repository = new D1ManualReadingRepository(proxy.env.DB);
		const statuses = await repository.listManualReadingStatuses({
			tenantId,
			readerUserId: userId,
		});
		expect(statuses).toContainEqual({
			manualId: "manual-skill-1",
			currentVersionNumber: 1,
			readAt: "2026-03-07T00:00:00Z",
		});
		expect(statuses).toContainEqual({
			manualId: "manual-status-1",
			currentVersionNumber: 2,
			readAt: null,
		});
		expect(statuses.map((status) => status.manualId)).not.toContain(
			"manual-status-other-tenant",
		);
		await runSql(`
			INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES
				('${tenantId}', 'manual-status-1', 2, '${userId}', '2026-03-07T00:00:00Z');
		`);
		expect(
			(
				await repository.listManualReadingStatuses({
					tenantId,
					readerUserId: userId,
				})
			).find((status) => status.manualId === "manual-status-1"),
		).toEqual({
			manualId: "manual-status-1",
			currentVersionNumber: 2,
			readAt: "2026-03-07T00:00:00Z",
		});
		expect(
			(
				await repository.listManualReadingStatuses({
					tenantId: otherTenantId,
					readerUserId: userId,
				})
			).map((status) => status.manualId),
		).toEqual(["manual-status-other-tenant"]);
	});

	it("counts the questions each person asked on the manuals linked to a skill, excluding unlinked works", async () => {
		const repository = new D1ManualQuestionRepository(proxy.env.DB);
		expect(
			await repository.listManualQuestionCountsBySkill({
				tenantId,
				skillId: "skill-questions" as SkillId,
			}),
		).toEqual([
			{ askedByUserId: userId, questionCount: 2 },
			{ askedByUserId: otherUserId, questionCount: 1 },
		]);
	});

	it("lists the assessments of one person across skills, in assessment order", async () => {
		const repository = new D1SkillAssessmentRepository(proxy.env.DB);
		const assessments = await repository.listSkillAssessmentsByAssessedUser({
			tenantId,
			assessedUserId: "user-assess-1" as UserId,
		});
		expect(assessments.map((assessment) => assessment.skillId)).toEqual([
			"skill-questions",
			"skill-assess-2",
		]);
		expect(assessments.map((assessment) => assessment.assessedUserId)).toEqual([
			"user-assess-1",
			"user-assess-1",
		]);
	});
});

describe("D1SkillWorkOccurrenceRepository against a local D1 database", () => {
	it("returns each occurrence with its analysis and counts a recording shared by two analyses once", async () => {
		const repository = new D1SkillWorkOccurrenceRepository(proxy.env.DB);
		const occurrences = await repository.listSkillWorkOccurrences({
			tenantId,
			workIds: ["work-old", "work-new"],
		});

		expect(occurrences).toHaveLength(3);
		expect(
			selectCountedSkillWorkOccurrences({
				occurrences,
				linkedWorkIds: ["work-old", "work-new"],
			}).map((occurrence) => [occurrence.recordingId, occurrence.workId]),
		).toEqual([
			["recording-shared", "work-new"],
			["recording-solo", "work-new"],
		]);
	});

	it.each([
		{ name: "no works", workIds: [], expectedCount: 0 },
		{
			name: "works of another tenant only",
			workIds: ["work-other"],
			expectedCount: 0,
		},
	])(
		"returns $expectedCount occurrences for $name",
		async ({ workIds, expectedCount }) => {
			const repository = new D1SkillWorkOccurrenceRepository(proxy.env.DB);
			expect(
				await repository.listSkillWorkOccurrences({ tenantId, workIds }),
			).toHaveLength(expectedCount);
		},
	);
});
