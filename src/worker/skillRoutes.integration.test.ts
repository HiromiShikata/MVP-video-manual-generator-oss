import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { D1SkillDatabase } from "../adapter/d1/D1SkillDatabase";
import type { User } from "../domain/user/User";
import worker from "./index";

type Proxy = PlatformProxy<{ DB: D1SkillDatabase }>;
const persistDirectory = mkdtempSync(
	join(tmpdir(), "skill-routes-integration-"),
);
const migrationDirectory = join(process.cwd(), "migrations");
let proxy: Proxy;

const routes = [
	{ method: "GET", path: "/api/skills" },
	{
		method: "POST",
		path: "/api/skills",
		body: { skillName: "Invoice", workIds: [] },
	},
	{ method: "GET", path: "/api/skills/skill-1" },
	{ method: "POST", path: "/api/skills/skill-1/works", body: { workIds: [] } },
	{ method: "DELETE", path: "/api/skills/skill-1/works/work-1" },
	{
		method: "POST",
		path: "/api/skills/skill-1/assessments",
		body: {
			assessedUserId: "user-1",
			assessmentKind: "selfReport",
			skillLevel: 1,
			commentText: null,
		},
	},
	{
		method: "POST",
		path: "/api/skills/skill-1/sharing-requests",
		body: { recipientUserId: "user-2" },
	},
	{ method: "GET", path: "/api/users/user-1/skills" },
	{ method: "GET", path: "/api/skill-assessments/export" },
	{ method: "POST", path: "/api/manuals/manual-1/versions/1/readings" },
	{ method: "GET", path: "/api/manuals/manual-1/reading-status" },
	{ method: "GET", path: "/api/manual-reading-statuses" },
	{ method: "GET", path: "/api/manuals/manual-1/questions" },
	{
		method: "POST",
		path: "/api/manuals/manual-1/questions",
		body: { manualVersionNumber: 1, stepNumber: 1, questionText: "Where?" },
	},
	{
		method: "POST",
		path: "/api/manual-questions/question-1/answer",
		body: { answerText: "Here" },
	},
	{ method: "GET", path: "/api/manual-questions?status=unanswered" },
] as const;

const request = (route: (typeof routes)[number]) =>
	new Request(`https://example.test${route.path}`, {
		method: route.method,
		headers: !("body" in route)
			? undefined
			: { "content-type": "application/json" },
		body: !("body" in route) ? undefined : JSON.stringify(route.body),
	});

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1SkillDatabase }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	const statements = readdirSync(migrationDirectory)
		.filter((fileName) => fileName.endsWith(".sql"))
		.sort()
		.flatMap((migrationFile) =>
			readFileSync(join(migrationDirectory, migrationFile), "utf8")
				.split(";")
				.map((part) => part.trim())
				.filter(Boolean),
		);
	for (const statement of statements.filter((part) => /^PRAGMA\b/i.test(part)))
		await proxy.env.DB.prepare(statement).run();
	await proxy.env.DB.batch(
		statements
			.filter((part) => !/^PRAGMA\b/i.test(part))
			.map((statement) => proxy.env.DB.prepare(statement)),
	);
	await proxy.env.DB.batch([
		proxy.env.DB.prepare(
			"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
		).bind("tenant-1", "Tenant 1"),
		proxy.env.DB.prepare(
			"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
		).bind("tenant-2", "Tenant 2"),
		proxy.env.DB.prepare(
			"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
		).bind("organization-1", "tenant-1", "Organization 1"),
		proxy.env.DB.prepare(
			"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
		).bind("junior", "tenant-1", 1, "Junior"),
		proxy.env.DB.prepare(
			"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
		).bind("senior", "tenant-1", 2, "Senior"),
		proxy.env.DB.prepare(
			"INSERT INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?)",
		).bind(
			"manager-role",
			"tenant-1",
			"tenantDefined",
			"Manager",
			'["manageProficiency"]',
		),
		proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"user-1",
			"tenant-1",
			"User 1",
			"user-1@example.test",
			"unused",
			"active",
		),
		proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"user-2",
			"tenant-1",
			"User 2",
			"user-2@example.test",
			"unused",
			"active",
		),
		proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"user-3",
			"tenant-2",
			"User 3",
			"user-3@example.test",
			"unused",
			"active",
		),
		proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"user-4",
			"tenant-1",
			"Visible User",
			"user-4@example.test",
			"unused",
			"active",
		),
		proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"other-user",
			"tenant-2",
			"Other User",
			"other-user@example.test",
			"unused",
			"active",
		),
		proxy.env.DB.prepare(
			"INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
		).bind("user-1", "manager-role"),
		proxy.env.DB.prepare(
			"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
		).bind("user-1", "organization-1", "junior"),
		proxy.env.DB.prepare(
			"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
		).bind("user-2", "organization-1", "senior"),
		proxy.env.DB.prepare(
			"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
		).bind("user-4", "organization-1", "junior"),
		proxy.env.DB.prepare(
			"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
		).bind("analysis-1", "tenant-1", "2026-12-29T00:00:00.000Z", 3),
		proxy.env.DB.prepare(
			"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
		).bind("work-old", "analysis-1", "Invoice", 1, 60),
		proxy.env.DB.prepare(
			"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
		).bind("work-new", "analysis-1", "Invoice", 1, 60),
		proxy.env.DB.prepare(
			"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"skill-1",
			"tenant-1",
			"invoice",
			"Invoice",
			"user-1",
			"2026-12-29T00:00:00.000Z",
		),
		proxy.env.DB.prepare(
			"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"skill-no-work",
			"tenant-1",
			"empty",
			"Empty",
			"user-1",
			"2026-12-29T00:00:00.000Z",
		),
		proxy.env.DB.prepare(
			"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"skill-other-tenant",
			"tenant-2",
			"invoice",
			"Invoice",
			"other-user",
			"2026-12-29T00:00:00.000Z",
		),
		proxy.env.DB.prepare(
			"INSERT INTO skill_works (skill_id, tenant_id, work_id, link_status) VALUES (?, ?, ?, ?)",
		).bind("skill-1", "tenant-1", "work-old", "linked"),
		proxy.env.DB.prepare(
			"INSERT INTO skill_works (skill_id, tenant_id, work_id, link_status) VALUES (?, ?, ?, ?)",
		).bind("skill-1", "tenant-1", "work-new", "linked"),
		proxy.env.DB.prepare(
			"INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES (?, ?, ?)",
		).bind("manual-1", "work-new", 0),
		proxy.env.DB.prepare(
			"INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES (?, ?, ?, ?)",
		).bind("manual-1", 1, "2026-12-29T00:00:00.000Z", "[]"),
		proxy.env.DB.prepare(
			"INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES (?, ?, ?, ?, ?)",
		).bind("tenant-1", "manual-1", 1, "user-4", "2026-12-30T00:00:00.000Z"),
		proxy.env.DB.prepare(
			"INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES (?, ?, ?, ?, ?)",
		).bind("tenant-1", "manual-1", 1, "user-3", "2026-12-30T00:00:00.000Z"),
		proxy.env.DB.prepare(
			"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		).bind(
			"assessment-user-4",
			"tenant-1",
			"skill-1",
			"user-4",
			"user-1",
			"supervisorConfirmation",
			2,
			"",
			"2026-12-30T00:00:00.000Z",
		),
		proxy.env.DB.prepare(
			"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		).bind(
			"assessment-user-2",
			"tenant-1",
			"skill-1",
			"user-3",
			"user-1",
			"supervisorConfirmation",
			3,
			"",
			"2026-12-30T00:00:00.000Z",
		),
		proxy.env.DB.prepare(
			"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		).bind(
			"assessment-other-skill",
			"tenant-1",
			"skill-no-work",
			"user-4",
			"user-1",
			"supervisorConfirmation",
			1,
			"",
			"2026-12-30T00:00:00.000Z",
		),
	]);
}, 120000);

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("skill map worker feature gate", () => {
	it.each(routes)(
		"returns 404 for $method $path while skill-map is off",
		async (route) => {
			const response = await worker.fetch(request(route), {
				DB: proxy.env.DB,
				FEATURE_FLAGS: "manual",
				viewerResolver: async () => null,
			});
			expect(response.status).toBe(404);
		},
	);
});

describe("skill map worker route authentication and JSON mapping", () => {
	it.each(routes)(
		"handles $method $path when skill-map is on",
		async (route) => {
			const response = await worker.fetch(request(route), {
				DB: proxy.env.DB,
				FEATURE_FLAGS: "skill-map",
				viewerResolver: async () => null,
			});
			expect(response.status).toBe(401);
			expect(await response.json()).toEqual({ error: "unauthorized" });
		},
	);

	it("rejects malformed JSON and wrong request types with 400", async () => {
		const response = await worker.fetch(
			new Request("https://example.test/api/skills", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "{",
			}),
			{
				DB: proxy.env.DB,
				FEATURE_FLAGS: "skill-map",
				viewerResolver: async () => ({}) as never,
			},
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: "badRequest" });
	});
});

const viewer = {
	userId: "user-1",
	tenantId: "tenant-1",
	displayName: "User 1",
	loginEmail: "user-1@example.test",
	roleIds: ["manager-role"],
	userOrganizationPositions: [
		{
			userId: "user-1",
			organizationId: "organization-1",
			positionId: "junior",
		},
	],
	userOrganizations: [],
	accountStatus: "active",
} as unknown as User;

const sharingRequest = (skillId: string, recipientUserId: string) =>
	new Request(`https://example.test/api/skills/${skillId}/sharing-requests`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ recipientUserId }),
	});

describe("skill sharing request route", () => {
	it("creates a reading without a request body when the flag is on", async () => {
		const readingViewer = {
			...viewer,
			userId: "user-2",
			roleIds: ["manager-role"],
			userOrganizationPositions: [
				{
					userId: "user-2",
					organizationId: "organization-1",
					positionId: "senior",
				},
			],
		} as User;
		const response = await worker.fetch(
			new Request(
				"https://example.test/api/manuals/manual-1/versions/1/readings",
				{ method: "POST" },
			),
			{
				DB: proxy.env.DB,
				FEATURE_FLAGS: "skill-map",
				viewerResolver: async () => readingViewer,
			},
		);
		expect(response.status).toBe(201);
		const record = (await response.json()) as { readAt: string };
		expect(record.readAt.endsWith("Z")).toBe(true);
		expect(Number.isNaN(new Date(record.readAt).getTime())).toBe(false);
	});

	it("returns 404 for a reading without a request body when the flag is off", async () => {
		const response = await worker.fetch(
			new Request(
				"https://example.test/api/manuals/manual-1/versions/1/readings",
				{ method: "POST" },
			),
			{
				DB: proxy.env.DB,
				FEATURE_FLAGS: "manual",
				viewerResolver: async () => viewer,
			},
		);
		expect(response.status).toBe(404);
	});

	it("scopes skill detail and list responses to visible people", async () => {
		const detailViewer = {
			...viewer,
			userId: "user-1",
			roleIds: ["manager-role"],
			userOrganizationPositions: [
				{
					userId: "user-1",
					organizationId: "organization-1",
					positionId: "senior",
				},
			],
		} as User;
		const detailResponse = await worker.fetch(
			new Request("https://example.test/api/skills/skill-1"),
			{
				DB: proxy.env.DB,
				FEATURE_FLAGS: "skill-map",
				viewerResolver: async () => detailViewer,
			},
		);
		const detail = (await detailResponse.json()) as {
			people: Array<{ userId: string }>;
			manual: { readPersonCount: number };
			assessmentHistory: Array<{
				skillAssessmentId: string;
				assessedUserId: string;
			}>;
		};
		expect(detailResponse.status).toBe(200);
		expect(detail.people.map((person) => person.userId)).toContain("user-4");
		expect(detail.people.map((person) => person.userId)).not.toContain(
			"user-3",
		);
		expect(detail.manual.readPersonCount).toBe(1);
		expect(
			detail.assessmentHistory.map((assessment) => assessment.assessedUserId),
		).not.toContain("user-3");
		expect(
			detail.assessmentHistory.map(
				(assessment) => assessment.skillAssessmentId,
			),
		).toEqual(["assessment-user-4"]);

		const listResponse = await worker.fetch(
			new Request("https://example.test/api/skills"),
			{
				DB: proxy.env.DB,
				FEATURE_FLAGS: "skill-map",
				viewerResolver: async () => detailViewer,
			},
		);
		const list = (await listResponse.json()) as {
			people: Array<{ userId: string }>;
		};
		expect(list.people.map((person) => person.userId)).toContain("user-4");
		expect(list.people.map((person) => person.userId)).not.toContain("user-3");
	});

	it("creates a request for the newest linked work and rejects an unanswered duplicate", async () => {
		const environment = {
			DB: proxy.env.DB,
			FEATURE_FLAGS: "skill-map",
			viewerResolver: async () => viewer,
		};
		const response = await worker.fetch(
			sharingRequest("skill-1", "user-2"),
			environment,
		);
		expect(response.status).toBe(201);
		const body = (await response.json()) as {
			skillSharingRequestId: string;
		};
		expect(body.skillSharingRequestId).toBeTruthy();
		const skillRequest = await proxy.env.DB.prepare(
			"SELECT work_sharing_request_id FROM skill_sharing_requests WHERE skill_sharing_request_id = ?",
		)
			.bind(body.skillSharingRequestId)
			.first<{ work_sharing_request_id: string }>();
		const workSharingRequestId = skillRequest?.work_sharing_request_id;
		expect(workSharingRequestId).toBeTruthy();
		const workRequest = await proxy.env.DB.prepare(
			"SELECT work_sharing_request_id, recipient_user_id, work_id, request_status FROM work_sharing_requests WHERE work_sharing_request_id = ?",
		)
			.bind(workSharingRequestId)
			.first();
		expect(workRequest).toMatchObject({
			recipient_user_id: "user-2",
			work_id: "work-new",
			request_status: "unanswered",
		});
		expect(skillRequest).toEqual({
			work_sharing_request_id: workSharingRequestId,
		});

		const duplicate = await worker.fetch(
			sharingRequest("skill-1", "user-2"),
			environment,
		);
		expect(duplicate.status).toBe(409);
	});

	it.each([
		{
			name: "viewer lacks manageProficiency",
			recipientUserId: "user-2",
			viewer: { ...viewer, roleIds: [] },
			expectedStatus: 403,
		},
		{
			name: "recipient is outside the viewable range",
			recipientUserId: "user-3",
			viewer,
			expectedStatus: 403,
		},
		{
			name: "skill belongs to another tenant",
			recipientUserId: "user-2",
			viewer,
			skillId: "skill-other-tenant",
			expectedStatus: 404,
		},
		{
			name: "skill has no linked work",
			recipientUserId: "user-2",
			viewer,
			skillId: "skill-no-work",
			expectedStatus: 400,
		},
	])(
		"returns $expectedStatus when $name",
		async ({
			recipientUserId,
			viewer: fixtureViewer,
			skillId = "skill-1",
			expectedStatus,
		}) => {
			const response = await worker.fetch(
				sharingRequest(skillId, recipientUserId),
				{
					DB: proxy.env.DB,
					FEATURE_FLAGS: "skill-map",
					viewerResolver: async () => fixtureViewer as User,
				},
			);
			expect(response.status).toBe(expectedStatus);
		},
	);
});
