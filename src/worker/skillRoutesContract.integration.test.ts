import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { D1SkillDatabase } from "../adapter/d1/D1SkillDatabase";
import {
	type R2Like,
	R2ManualDocumentStore,
} from "../adapter/r2/R2ManualDocumentStore";
import type { ManualDocument } from "../domain/manual/createManualDocument";
import type { RecordingId } from "../domain/shared/ids";
import type { User } from "../domain/user/User";
import worker from "./index";

type Proxy = PlatformProxy<{ DB: D1SkillDatabase; RECORDINGS: R2Like }>;
type JsonRecord = Record<string, unknown>;

const persistDirectory = mkdtempSync(join(tmpdir(), "skill-contract-"));
const migrationDirectory = join(process.cwd(), "migrations");
let proxy: Proxy;
let createdQuestionId: string;
let createdQuestionAskedAt: string;
let createdQuestionAnsweredAt: string;
let manualDocumentReads = 0;

const viewer = {
	userId: "person-viewer",
	tenantId: "tenant-a",
	displayName: "Person Viewer",
	loginEmail: "viewer@example.test",
	roleIds: ["manager-role"],
	userOrganizationPositions: [
		{
			userId: "person-viewer",
			organizationId: "organization-a",
			positionId: "senior",
		},
	],
	userOrganizations: [
		{ userId: "person-viewer", organizationId: "organization-a" },
	],
	accountStatus: "active",
} as User;

const database = () => proxy.env.DB;
const countedRecordings: R2Like = {
	put: (key, value) => proxy.env.RECORDINGS.put(key, value),
	get: async (key) => {
		if (key.startsWith("manuals/")) manualDocumentReads += 1;
		return proxy.env.RECORDINGS.get(key);
	},
};
const sql = async (statement: string, ...values: unknown[]) =>
	database()
		.prepare(statement)
		.bind(...values)
		.run();
const request = (path: string, method = "GET", body?: unknown) =>
	new Request(`https://example.test${path}`, {
		method,
		headers:
			body === undefined ? undefined : { "content-type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
const fetchRoute = async (
	path: string,
	method = "GET",
	body?: unknown,
	fixtureViewer = viewer,
	databaseBinding = database(),
) =>
	worker.fetch(request(path, method, body), {
		DB: databaseBinding,
		RECORDINGS: countedRecordings,
		FEATURE_FLAGS: "skill-map",
		viewerResolver: async () => fixtureViewer,
	});
const bodyOf = async (response: Response) =>
	(await response.json()) as JsonRecord;
const sorted = <T extends JsonRecord>(values: T[], key: keyof T) =>
	[...values].sort((first, second) =>
		String(first[key]).localeCompare(String(second[key])),
	);

beforeAll(async () => {
	proxy = await getPlatformProxy<{
		DB: D1SkillDatabase;
		RECORDINGS: R2Like;
	}>({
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
		await database().prepare(statement).run();
	await database().batch(
		statements
			.filter((part) => !/^PRAGMA\b/i.test(part))
			.map((statement) => database().prepare(statement)),
	);
	await database().batch([
		database()
			.prepare("INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)")
			.bind("tenant-a", "Tenant A"),
		database()
			.prepare("INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)")
			.bind("tenant-b", "Tenant B"),
		database()
			.prepare(
				"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
			)
			.bind("organization-a", "tenant-a", "Organization A"),
		database()
			.prepare(
				"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
			)
			.bind("organization-b", "tenant-a", "Organization B"),
		database()
			.prepare(
				"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
			)
			.bind("organization-c", "tenant-a", "Organization C"),
		database()
			.prepare(
				"INSERT INTO organizations (organization_id, tenant_id, organization_name) VALUES (?, ?, ?)",
			)
			.bind("organization-other", "tenant-b", "Other Organization"),
		database()
			.prepare(
				"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
			)
			.bind("junior", "tenant-a", 1, "Junior"),
		database()
			.prepare(
				"INSERT INTO positions (position_id, tenant_id, position_rank, position_name) VALUES (?, ?, ?, ?)",
			)
			.bind("senior", "tenant-a", 2, "Senior"),
		database()
			.prepare(
				"INSERT INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?)",
			)
			.bind(
				"manager-role",
				"tenant-a",
				"tenantDefined",
				"Manager",
				'["manageProficiency","exportProficiency"]',
			),
		database()
			.prepare(
				"INSERT INTO roles (role_id, tenant_id, role_kind, role_name, permission_codes) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("plain-role", "tenant-a", "tenantDefined", "Plain", "[]"),
		database()
			.prepare(
				"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind(
				"person-viewer",
				"tenant-a",
				"Person Viewer",
				"viewer@example.test",
				"unused",
				"active",
			),
		database()
			.prepare(
				"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind(
				"person-dual",
				"tenant-a",
				"Person Dual",
				"dual@example.test",
				"unused",
				"active",
			),
		database()
			.prepare(
				"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind(
				"person-outside",
				"tenant-a",
				"Person Outside",
				"outside@example.test",
				"unused",
				"active",
			),
		database()
			.prepare(
				"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind(
				"person-c",
				"tenant-a",
				"Person C",
				"person-c@example.test",
				"unused",
				"active",
			),
		database()
			.prepare(
				"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind(
				"person-other-tenant",
				"tenant-b",
				"Person Other",
				"other@example.test",
				"unused",
				"active",
			),
		database()
			.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)")
			.bind("person-viewer", "manager-role"),
		database()
			.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)")
			.bind("person-dual", "plain-role"),
		database()
			.prepare(
				"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
			)
			.bind("person-viewer", "organization-a", "senior"),
		database()
			.prepare(
				"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
			)
			.bind("person-dual", "organization-a", "junior"),
		database()
			.prepare(
				"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
			)
			.bind("person-dual", "organization-b", "senior"),
		database()
			.prepare(
				"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
			)
			.bind("person-outside", "organization-c", "junior"),
		database()
			.prepare(
				"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
			)
			.bind("person-c", "organization-c", "junior"),
		database()
			.prepare(
				"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
			)
			.bind("person-viewer", "organization-a"),
		database()
			.prepare(
				"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
			)
			.bind("person-dual", "organization-a"),
		database()
			.prepare(
				"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
			)
			.bind("person-dual", "organization-b"),
		database()
			.prepare(
				"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
			)
			.bind("person-c", "organization-c"),
		database()
			.prepare(
				"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
			)
			.bind("analysis-old", "tenant-a", "2026-12-28T00:00:00.000Z", 3),
		database()
			.prepare(
				"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
			)
			.bind("analysis-new", "tenant-a", "2026-12-29T00:00:00.000Z", 3),
		database()
			.prepare(
				"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("work-one-old", "analysis-old", "Invoice Entry", 1, 60),
		database()
			.prepare(
				"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("work-one", "analysis-new", "Invoice Entry", 1, 60),
		database()
			.prepare(
				"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("work-two", "analysis-new", "Expense Review", 1, 60),
		database()
			.prepare(
				"INSERT INTO recordings (recording_id, recorder_user_id, started_at, recording_status) VALUES (?, ?, ?, ?)",
			)
			.bind(
				"recording-viewer",
				"person-viewer",
				"2026-12-29T01:00:00.000Z",
				"stopped",
			),
		database()
			.prepare(
				"INSERT INTO recordings (recording_id, recorder_user_id, started_at, recording_status) VALUES (?, ?, ?, ?)",
			)
			.bind(
				"recording-dual-a",
				"person-dual",
				"2026-12-29T02:00:00.000Z",
				"stopped",
			),
		database()
			.prepare(
				"INSERT INTO recordings (recording_id, recorder_user_id, started_at, recording_status) VALUES (?, ?, ?, ?)",
			)
			.bind(
				"recording-dual-b",
				"person-dual",
				"2026-12-29T03:00:00.000Z",
				"stopped",
			),
		database()
			.prepare(
				"INSERT INTO recordings (recording_id, recorder_user_id, started_at, recording_status) VALUES (?, ?, ?, ?)",
			)
			.bind(
				"recording-dual-c",
				"person-dual",
				"2026-12-29T04:00:00.000Z",
				"stopped",
			),
		database()
			.prepare(
				"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("work-one-old", "recording-viewer", "person-viewer", 0, 100),
		database()
			.prepare(
				"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("work-one", "recording-viewer", "person-viewer", 0, 40),
		database()
			.prepare(
				"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("work-one", "recording-dual-a", "person-dual", 0, 30),
		database()
			.prepare(
				"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("work-one", "recording-dual-b", "person-dual", 0, 50),
		database()
			.prepare(
				"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
			)
			.bind("work-one", "recording-dual-c", "person-dual", 0, 70),
	]);
	await sql(
		"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
		"skill-invoice",
		"tenant-a",
		"invoice entry",
		"Invoice Entry",
		"person-viewer",
		"2026-12-29T00:00:00.000Z",
	);
	await sql(
		"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
		"skill-expense",
		"tenant-a",
		"expense review",
		"Expense Review",
		"person-viewer",
		"2026-12-29T00:00:00.000Z",
	);
	await sql(
		"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
		"skill-other",
		"tenant-b",
		"invoice entry",
		"Invoice Entry",
		"person-other-tenant",
		"2026-12-29T00:00:00.000Z",
	);
	await sql(
		"INSERT INTO skill_works (skill_id, tenant_id, work_id, link_status) VALUES (?, ?, ?, ?)",
		"skill-invoice",
		"tenant-a",
		"work-one-old",
		"linked",
	);
	await sql(
		"INSERT INTO skill_works (skill_id, tenant_id, work_id, link_status) VALUES (?, ?, ?, ?)",
		"skill-invoice",
		"tenant-a",
		"work-one",
		"linked",
	);
	await sql(
		"INSERT INTO skill_works (skill_id, tenant_id, work_id, link_status) VALUES (?, ?, ?, ?)",
		"skill-expense",
		"tenant-a",
		"work-two",
		"linked",
	);
	await sql(
		"INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES (?, ?, ?)",
		"manual-invoice",
		"work-one",
		0,
	);
	await sql(
		"INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES (?, ?, ?, ?)",
		"manual-invoice",
		1,
		"2026-12-28T00:00:00.000Z",
		"[]",
	);
	await sql(
		"INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES (?, ?, ?)",
		"manual-old-work",
		"work-one-old",
		0,
	);
	await sql(
		"INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES (?, ?, ?, ?)",
		"manual-old-work",
		1,
		"2026-12-30T00:00:00.000Z",
		"[]",
	);
	await sql(
		"INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES (?, ?, ?, ?)",
		"manual-invoice",
		2,
		"2026-12-31T00:00:00.000Z",
		"[]",
	);
	await sql(
		"INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES (?, ?, ?, ?, ?)",
		"tenant-a",
		"manual-invoice",
		1,
		"person-viewer",
		"2026-12-29T10:00:00.000Z",
	);
	await sql(
		"INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES (?, ?, ?, ?, ?)",
		"tenant-a",
		"manual-invoice",
		2,
		"person-dual",
		"2026-12-29T11:00:00.000Z",
	);
	await sql(
		"INSERT INTO manual_readings (tenant_id, manual_id, manual_version_number, reader_user_id, completed_at) VALUES (?, ?, ?, ?, ?)",
		"tenant-a",
		"manual-old-work",
		1,
		"person-dual",
		"2026-12-29T12:30:00.000Z",
	);
	await new R2ManualDocumentStore(proxy.env.RECORDINGS).saveManualDocument({
		manualId: "manual-invoice" as never,
		manualVersionNumber: 2,
		document: {
			manualId: "manual-invoice" as never,
			manualVersionNumber: 2,
			prerequisites: [],
			completionCriteria: "Complete the invoice",
			steps: [
				{
					stepNumber: 1,
					instruction: "Open the invoice form",
					sceneRecordingId: "recording-viewer" as RecordingId,
					sceneRecordingOffsetSeconds: 0,
				},
				{
					stepNumber: 2,
					instruction: "Submit the invoice",
					sceneRecordingId: "recording-viewer" as RecordingId,
					sceneRecordingOffsetSeconds: 10,
				},
			],
		} satisfies ManualDocument,
	});
	await sql(
		"INSERT INTO manual_questions (manual_question_id, tenant_id, manual_id, manual_version_number, step_number, asked_by_user_id, question_text, asked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		"question-open",
		"tenant-a",
		"manual-invoice",
		2,
		1,
		"person-dual",
		"Where is the form?",
		"2026-12-29T12:00:00.000Z",
	);
	await sql(
		"INSERT INTO manual_questions (manual_question_id, tenant_id, manual_id, manual_version_number, step_number, asked_by_user_id, question_text, asked_at, answered_by_user_id, answer_text, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		"question-answered",
		"tenant-a",
		"manual-invoice",
		2,
		2,
		"person-viewer",
		"What is the limit?",
		"2026-12-29T12:01:00.000Z",
		"person-dual",
		"The limit is documented.",
		"2026-12-29T12:02:00.000Z",
	);
	await sql(
		"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		"assessment-old",
		"tenant-a",
		"skill-invoice",
		"person-dual",
		"person-viewer",
		"supervisorConfirmation",
		2,
		"old",
		"2026-12-28T00:00:00.000Z",
	);
	await sql(
		"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		"assessment-confirmed",
		"tenant-a",
		"skill-invoice",
		"person-dual",
		"person-viewer",
		"supervisorConfirmation",
		3,
		"confirmed",
		"2026-12-29T13:00:00.000Z",
	);
	await sql(
		"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
		"assessment-self",
		"tenant-a",
		"skill-invoice",
		"person-dual",
		"person-dual",
		"selfReport",
		2,
		"self",
		"2026-12-29T14:00:00.000Z",
	);
	await sql(
		"INSERT INTO work_sharing_requests (work_sharing_request_id, recipient_user_id, work_id, delivered_at, estimated_required_minutes, request_status) VALUES (?, ?, ?, ?, ?, ?)",
		"work-request-ended",
		"person-dual",
		"work-one",
		"2026-12-29T15:00:00.000Z",
		1,
		"unanswered",
	);
	await sql(
		"INSERT INTO work_sharing_sessions (work_sharing_session_id, work_sharing_request_id, sharing_mode, sharing_method, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)",
		"sharing-ended",
		"work-request-ended",
		"screen",
		"recording",
		"2026-12-29T16:00:00.000Z",
		"2026-12-29T17:00:00.000Z",
	);
	await sql(
		"INSERT INTO skill_sharing_requests (skill_sharing_request_id, tenant_id, skill_id, requester_user_id, recipient_user_id, requested_at, work_sharing_request_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
		"skill-request-ended",
		"tenant-a",
		"skill-invoice",
		"person-viewer",
		"person-dual",
		"2026-12-29T15:00:00.000Z",
		"work-request-ended",
	);
}, 120000);

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("read routes", () => {
	it("returns the complete filtered skill list", async () => {
		const response = await fetchRoute(
			"/api/skills?organizationId=organization-a",
		);
		expect(response.status).toBe(200);
		const body = await bodyOf(response);
		body.people = sorted(body.people as JsonRecord[], "userId");
		expect(body).toEqual({
			skills: [
				{
					skillId: "skill-expense",
					skillName: "Expense Review",
					independentPersonCount: 0,
					manual: null,
				},
				{
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					independentPersonCount: 1,
					manual: { manualId: "manual-invoice", manualVersionNumber: 2 },
				},
			],
			people: [
				{
					userId: "person-dual",
					userName: "Person Dual",
					organizationId: "organization-a",
					organizationName: "Organization A",
					levels: [
						{
							skillId: "skill-expense",
							confirmedLevel: null,
							candidateLevel: null,
							occurrenceCount: 0,
							medianDurationSeconds: null,
						},
						{
							skillId: "skill-invoice",
							confirmedLevel: 3,
							candidateLevel: 4,
							occurrenceCount: 3,
							medianDurationSeconds: 50,
						},
					],
				},
				{
					userId: "person-viewer",
					userName: "Person Viewer",
					organizationId: "organization-a",
					organizationName: "Organization A",
					levels: [
						{
							skillId: "skill-expense",
							confirmedLevel: null,
							candidateLevel: null,
							occurrenceCount: 0,
							medianDurationSeconds: null,
						},
						{
							skillId: "skill-invoice",
							confirmedLevel: null,
							candidateLevel: 2,
							occurrenceCount: 1,
							medianDurationSeconds: 40,
						},
					],
				},
			],
			organizations: [
				{
					organizationId: "organization-a",
					organizationName: "Organization A",
				},
			],
			canManageProficiency: true,
			canExportProficiency: true,
		});
	});

	it("keeps organizations independent of an unfiltered view and rejects an unviewable filter", async () => {
		const unfiltered = await fetchRoute("/api/skills");
		expect(unfiltered.status).toBe(200);
		const unfilteredBody = await bodyOf(unfiltered);
		unfilteredBody.people = sorted(
			unfilteredBody.people as JsonRecord[],
			"userId",
		);
		expect.soft(unfilteredBody).toEqual({
			skills: [
				{
					skillId: "skill-expense",
					skillName: "Expense Review",
					independentPersonCount: 0,
					manual: null,
				},
				{
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					independentPersonCount: 1,
					manual: { manualId: "manual-invoice", manualVersionNumber: 2 },
				},
			],
			people: [
				{
					userId: "person-dual",
					userName: "Person Dual",
					organizationId: "organization-a",
					organizationName: "Organization A",
					levels: [
						{
							skillId: "skill-expense",
							confirmedLevel: null,
							candidateLevel: null,
							occurrenceCount: 0,
							medianDurationSeconds: null,
						},
						{
							skillId: "skill-invoice",
							confirmedLevel: 3,
							candidateLevel: 4,
							occurrenceCount: 3,
							medianDurationSeconds: 50,
						},
					],
				},
				{
					userId: "person-viewer",
					userName: "Person Viewer",
					organizationId: "organization-a",
					organizationName: "Organization A",
					levels: [
						{
							skillId: "skill-expense",
							confirmedLevel: null,
							candidateLevel: null,
							occurrenceCount: 0,
							medianDurationSeconds: null,
						},
						{
							skillId: "skill-invoice",
							confirmedLevel: null,
							candidateLevel: 2,
							occurrenceCount: 1,
							medianDurationSeconds: 40,
						},
					],
				},
			],
			organizations: [
				{
					organizationId: "organization-a",
					organizationName: "Organization A",
				},
			],
			canManageProficiency: true,
			canExportProficiency: true,
		});

		const hidden = await fetchRoute(
			"/api/skills?organizationId=organization-b",
		);
		expect(hidden.status).toBe(200);
		expect(await bodyOf(hidden)).toEqual({
			skills: [
				{
					skillId: "skill-expense",
					skillName: "Expense Review",
					independentPersonCount: 0,
					manual: null,
				},
				{
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					independentPersonCount: 0,
					manual: { manualId: "manual-invoice", manualVersionNumber: 2 },
				},
			],
			people: [],
			organizations: [
				{
					organizationId: "organization-a",
					organizationName: "Organization A",
				},
			],
			canManageProficiency: true,
			canExportProficiency: true,
		});
	});

	it("returns only the header when the CSV organization filter is not viewable", async () => {
		const response = await fetchRoute(
			"/api/skill-assessments/export?organizationId=organization-b",
		);
		expect(response.status).toBe(200);
		const bytes = new Uint8Array(await response.arrayBuffer());
		expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
		expect(new TextDecoder().decode(bytes.slice(3))).toBe(
			"社員名,組織,スキル,段階,段階の名前,確認者,確認日\n",
		);
	});

	it("returns the complete skill detail and person skill bodies", async () => {
		const detailResponse = await fetchRoute("/api/skills/skill-invoice");
		expect(detailResponse.status).toBe(200);
		const detail = await bodyOf(detailResponse);
		expect({
			...detail,
			people: sorted(detail.people as JsonRecord[], "userId"),
			works: sorted(detail.works as JsonRecord[], "workId"),
			assessmentHistory: detail.assessmentHistory,
		}).toEqual({
			skillId: "skill-invoice",
			skillName: "Invoice Entry",
			independentPersonCount: 1,
			referenceDurationSeconds: 50,
			durationLimitSeconds: 100,
			manual: {
				manualId: "manual-invoice",
				manualVersionNumber: 2,
				readPersonCount: 1,
			},
			works: [
				{ workId: "work-one", workName: "Invoice Entry" },
				{ workId: "work-one-old", workName: "Invoice Entry" },
			],
			people: [
				{
					userId: "person-dual",
					userName: "Person Dual",
					organizationId: "organization-a",
					organizationName: "Organization A",
					confirmed: {
						skillAssessmentId: "assessment-confirmed",
						assessmentKind: "supervisorConfirmation",
						skillLevel: 3,
						commentText: "confirmed",
						assessedByUserId: "person-viewer",
						assessedByUserName: "Person Viewer",
						assessedAt: "2026-12-29T13:00:00.000Z",
					},
					selfReport: {
						skillAssessmentId: "assessment-self",
						assessmentKind: "selfReport",
						skillLevel: 2,
						commentText: "self",
						assessedByUserId: "person-dual",
						assessedByUserName: "Person Dual",
						assessedAt: "2026-12-29T14:00:00.000Z",
					},
					candidateLevel: 4,
					occurrenceCount: 3,
					medianDurationSeconds: 50,
					lastPerformedAt: "2026-12-29T04:00:00.000Z",
					manualReadAt: "2026-12-29T11:00:00.000Z",
					nextRequirement: { kind: "none" },
					questionCount: 1,
				},
				{
					userId: "person-viewer",
					userName: "Person Viewer",
					organizationId: "organization-a",
					organizationName: "Organization A",
					confirmed: null,
					selfReport: null,
					candidateLevel: 2,
					occurrenceCount: 1,
					medianDurationSeconds: 40,
					lastPerformedAt: "2026-12-29T01:00:00.000Z",
					manualReadAt: null,
					nextRequirement: {
						kind: "recordOccurrences",
						remainingOccurrenceCount: 2,
					},
					questionCount: 1,
				},
			],
			assessmentHistory: [
				{
					skillAssessmentId: "assessment-self",
					assessmentKind: "selfReport",
					skillLevel: 2,
					commentText: "self",
					assessedByUserId: "person-dual",
					assessedByUserName: "Person Dual",
					assessedAt: "2026-12-29T14:00:00.000Z",
					assessedUserId: "person-dual",
					assessedUserName: "Person Dual",
				},
				{
					skillAssessmentId: "assessment-confirmed",
					assessmentKind: "supervisorConfirmation",
					skillLevel: 3,
					commentText: "confirmed",
					assessedByUserId: "person-viewer",
					assessedByUserName: "Person Viewer",
					assessedAt: "2026-12-29T13:00:00.000Z",
					assessedUserId: "person-dual",
					assessedUserName: "Person Dual",
				},
				{
					skillAssessmentId: "assessment-old",
					assessmentKind: "supervisorConfirmation",
					skillLevel: 2,
					commentText: "old",
					assessedByUserId: "person-viewer",
					assessedByUserName: "Person Viewer",
					assessedAt: "2026-12-28T00:00:00.000Z",
					assessedUserId: "person-dual",
					assessedUserName: "Person Dual",
				},
			],
			canManageProficiency: true,
		});

		const personResponse = await fetchRoute("/api/users/person-dual/skills");
		expect(personResponse.status).toBe(200);
		const person = await bodyOf(personResponse);
		expect(person).toEqual({
			userId: "person-dual",
			userName: "Person Dual",
			organizationName: "Organization A",
			isViewer: false,
			skills: [
				{
					skillId: "skill-expense",
					skillName: "Expense Review",
					manual: null,
					confirmed: null,
					selfReport: null,
					candidateLevel: null,
					occurrenceCount: 0,
					medianDurationSeconds: null,
					lastPerformedAt: null,
					manualReadAt: null,
					nextRequirement: { kind: "readCurrentManual" },
					questionCount: 0,
				},
				{
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					manual: { manualId: "manual-invoice", manualVersionNumber: 2 },
					confirmed: {
						skillAssessmentId: "assessment-confirmed",
						assessmentKind: "supervisorConfirmation",
						skillLevel: 3,
						commentText: "confirmed",
						assessedByUserId: "person-viewer",
						assessedByUserName: "Person Viewer",
						assessedAt: "2026-12-29T13:00:00.000Z",
					},
					selfReport: {
						skillAssessmentId: "assessment-self",
						assessmentKind: "selfReport",
						skillLevel: 2,
						commentText: "self",
						assessedByUserId: "person-dual",
						assessedByUserName: "Person Dual",
						assessedAt: "2026-12-29T14:00:00.000Z",
					},
					candidateLevel: 4,
					occurrenceCount: 3,
					medianDurationSeconds: 50,
					lastPerformedAt: "2026-12-29T04:00:00.000Z",
					manualReadAt: "2026-12-29T11:00:00.000Z",
					nextRequirement: { kind: "none" },
					questionCount: 1,
				},
			],
			assessmentHistory: [
				{
					skillAssessmentId: "assessment-self",
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					assessmentKind: "selfReport",
					skillLevel: 2,
					commentText: "self",
					assessedByUserId: "person-dual",
					assessedByUserName: "Person Dual",
					assessedAt: "2026-12-29T14:00:00.000Z",
				},
				{
					skillAssessmentId: "assessment-confirmed",
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					assessmentKind: "supervisorConfirmation",
					skillLevel: 3,
					commentText: "confirmed",
					assessedByUserId: "person-viewer",
					assessedByUserName: "Person Viewer",
					assessedAt: "2026-12-29T13:00:00.000Z",
				},
				{
					skillAssessmentId: "assessment-old",
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					assessmentKind: "supervisorConfirmation",
					skillLevel: 2,
					commentText: "old",
					assessedByUserId: "person-viewer",
					assessedByUserName: "Person Viewer",
					assessedAt: "2026-12-28T00:00:00.000Z",
				},
			],
		});
	});

	it("returns the complete person skill response", async () => {
		const response = await fetchRoute("/api/users/person-dual/skills");
		expect(response.status).toBe(200);
		expect(await bodyOf(response)).toEqual({
			userId: "person-dual",
			userName: "Person Dual",
			organizationName: "Organization A",
			isViewer: false,
			skills: [
				{
					skillId: "skill-expense",
					skillName: "Expense Review",
					manual: null,
					confirmed: null,
					selfReport: null,
					candidateLevel: null,
					occurrenceCount: 0,
					medianDurationSeconds: null,
					lastPerformedAt: null,
					manualReadAt: null,
					nextRequirement: { kind: "readCurrentManual" },
					questionCount: 0,
				},
				{
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					manual: { manualId: "manual-invoice", manualVersionNumber: 2 },
					confirmed: {
						skillAssessmentId: "assessment-confirmed",
						assessmentKind: "supervisorConfirmation",
						skillLevel: 3,
						commentText: "confirmed",
						assessedByUserId: "person-viewer",
						assessedByUserName: "Person Viewer",
						assessedAt: "2026-12-29T13:00:00.000Z",
					},
					selfReport: {
						skillAssessmentId: "assessment-self",
						assessmentKind: "selfReport",
						skillLevel: 2,
						commentText: "self",
						assessedByUserId: "person-dual",
						assessedByUserName: "Person Dual",
						assessedAt: "2026-12-29T14:00:00.000Z",
					},
					candidateLevel: 4,
					occurrenceCount: 3,
					medianDurationSeconds: 50,
					lastPerformedAt: "2026-12-29T04:00:00.000Z",
					manualReadAt: "2026-12-29T11:00:00.000Z",
					nextRequirement: { kind: "none" },
					questionCount: 1,
				},
			],
			assessmentHistory: [
				{
					skillAssessmentId: "assessment-self",
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					assessmentKind: "selfReport",
					skillLevel: 2,
					commentText: "self",
					assessedByUserId: "person-dual",
					assessedByUserName: "Person Dual",
					assessedAt: "2026-12-29T14:00:00.000Z",
				},
				{
					skillAssessmentId: "assessment-confirmed",
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					assessmentKind: "supervisorConfirmation",
					skillLevel: 3,
					commentText: "confirmed",
					assessedByUserId: "person-viewer",
					assessedByUserName: "Person Viewer",
					assessedAt: "2026-12-29T13:00:00.000Z",
				},
				{
					skillAssessmentId: "assessment-old",
					skillId: "skill-invoice",
					skillName: "Invoice Entry",
					assessmentKind: "supervisorConfirmation",
					skillLevel: 2,
					commentText: "old",
					assessedByUserId: "person-viewer",
					assessedByUserName: "Person Viewer",
					assessedAt: "2026-12-28T00:00:00.000Z",
				},
			],
		});
		expect((await fetchRoute("/api/users/person-c/skills")).status).toBe(403);
	});
});

describe("skill map contract routes", () => {
	it("calls mutation, manual, question, CSV, flag and tenant routes", async () => {
		const createdSkill = await fetchRoute("/api/skills", "POST", {
			skillName: "New Skill",
			workIds: [],
		});
		expect(createdSkill.status).toBe(201);
		const createdSkillBody = await bodyOf(createdSkill);
		expect(Object.keys(createdSkillBody)).toEqual(["skillId", "created"]);
		expect(typeof createdSkillBody.skillId).toBe("string");
		expect(createdSkillBody.created).toBe(true);
		const existingSkill = await fetchRoute("/api/skills", "POST", {
			skillName: " invoice entry ",
			workIds: [],
		});
		expect(existingSkill.status).toBe(201);
		expect(await bodyOf(existingSkill)).toEqual({
			skillId: "skill-invoice",
			created: false,
		});
		const addedWorks = await fetchRoute(
			"/api/skills/skill-expense/works",
			"POST",
			{
				workIds: ["work-two"],
			},
		);
		expect(addedWorks.status).toBe(200);
		expect(await addedWorks.json()).toEqual({});
		const removedWork = await fetchRoute(
			"/api/skills/skill-expense/works/work-two",
			"DELETE",
		);
		expect(removedWork.status).toBe(204);
		const assessment = await fetchRoute(
			"/api/skills/skill-invoice/assessments",
			"POST",
			{
				assessedUserId: "person-dual",
				assessmentKind: "supervisorConfirmation",
				skillLevel: 3,
				commentText: null,
			},
		);
		expect(assessment.status).toBe(201);
		const assessmentBody = await bodyOf(assessment);
		expect(Object.keys(assessmentBody)).toEqual(["skillAssessmentId"]);
		const assessmentRow = await database()
			.prepare(
				"SELECT assessed_at FROM skill_assessments WHERE skill_assessment_id = ?",
			)
			.bind(assessmentBody.skillAssessmentId)
			.first<{ assessed_at: string }>();
		const readingResponse = await fetchRoute(
			"/api/manuals/manual-invoice/versions/2/readings",
			"POST",
		);
		expect(readingResponse.status).toBe(201);
		const reading = await bodyOf(readingResponse);
		expect(Object.keys(reading)).toEqual(["readAt"]);
		expect(typeof reading.readAt).toBe("string");
		const readingStatus = await bodyOf(
			await fetchRoute("/api/manuals/manual-invoice/reading-status"),
		);
		expect(readingStatus).toEqual({
			currentVersionNumber: 2,
			viewerReadAt: reading.readAt,
		});
		const readingStatuses = await fetchRoute("/api/manual-reading-statuses");
		expect(readingStatuses.status).toBe(200);
		expect(await bodyOf(readingStatuses)).toEqual({
			readingStatuses: [
				{
					manualId: "manual-old-work",
					currentVersionNumber: 1,
					viewerReadAt: null,
				},
				{
					manualId: "manual-invoice",
					currentVersionNumber: 2,
					viewerReadAt: reading.readAt,
				},
			],
		});
		manualDocumentReads = 0;
		const questions = await bodyOf(
			await fetchRoute("/api/manuals/manual-invoice/questions"),
		);
		expect.soft(manualDocumentReads).toBe(1);
		questions.questions = sorted(
			questions.questions as JsonRecord[],
			"manualQuestionId",
		);
		expect(questions).toEqual({
			questions: [
				{
					manualQuestionId: "question-answered",
					manualId: "manual-invoice",
					manualName: "Invoice Entry",
					manualVersionNumber: 2,
					stepNumber: 2,
					stepTitle: "Submit the invoice",
					questionText: "What is the limit?",
					askedByUserId: "person-viewer",
					askedByUserName: "Person Viewer",
					askedAt: "2026-12-29T12:01:00.000Z",
					answer: {
						answerText: "The limit is documented.",
						answeredByUserName: "Person Dual",
						answeredAt: "2026-12-29T12:02:00.000Z",
					},
					canAnswer: true,
				},
				{
					manualQuestionId: "question-open",
					manualId: "manual-invoice",
					manualName: "Invoice Entry",
					manualVersionNumber: 2,
					stepNumber: 1,
					stepTitle: "Open the invoice form",
					questionText: "Where is the form?",
					askedByUserId: "person-dual",
					askedByUserName: "Person Dual",
					askedAt: "2026-12-29T12:00:00.000Z",
					answer: null,
					canAnswer: true,
				},
			],
		});
		const createdQuestion = await fetchRoute(
			"/api/manuals/manual-invoice/questions",
			"POST",
			{
				manualVersionNumber: 2,
				stepNumber: 1,
				questionText: "How?",
			},
		);
		expect(createdQuestion.status).toBe(201);
		const createdQuestionBody = await bodyOf(createdQuestion);
		expect(Object.keys(createdQuestionBody)).toEqual(["manualQuestionId"]);
		expect(typeof createdQuestionBody.manualQuestionId).toBe("string");
		createdQuestionId = String(createdQuestionBody.manualQuestionId);
		const createdQuestionRow = await database()
			.prepare(
				"SELECT asked_at FROM manual_questions WHERE manual_question_id = ?",
			)
			.bind(createdQuestionId)
			.first<{ asked_at: string }>();
		createdQuestionAskedAt = createdQuestionRow?.asked_at ?? "";
		const answer = await fetchRoute(
			`/api/manual-questions/${createdQuestionBody.manualQuestionId}/answer`,
			"POST",
			{ answerText: "Use the form." },
		);
		expect(answer.status).toBe(200);
		expect(await answer.json()).toEqual({});
		const createdQuestionAnswerRow = await database()
			.prepare(
				"SELECT answered_at FROM manual_questions WHERE manual_question_id = ?",
			)
			.bind(createdQuestionId)
			.first<{ answered_at: string }>();
		createdQuestionAnsweredAt = createdQuestionAnswerRow?.answered_at ?? "";
		const unanswered = await fetchRoute(
			"/api/manual-questions?status=unanswered",
		);
		expect(unanswered.status).toBe(200);
		expect(await bodyOf(unanswered)).toEqual({
			questions: [
				{
					manualQuestionId: "question-open",
					manualId: "manual-invoice",
					manualName: "Invoice Entry",
					manualVersionNumber: 2,
					stepNumber: 1,
					stepTitle: "Open the invoice form",
					questionText: "Where is the form?",
					askedByUserId: "person-dual",
					askedByUserName: "Person Dual",
					askedAt: "2026-12-29T12:00:00.000Z",
					answer: null,
					canAnswer: true,
				},
			],
		});
		const csv = await fetchRoute(
			"/api/skill-assessments/export?organizationId=organization-a",
		);
		const csvBytes = new Uint8Array(await csv.arrayBuffer());
		expect([...csvBytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
		const csvText = new TextDecoder().decode(csvBytes.slice(3));
		expect(csvText).toBe(
			`社員名,組織,スキル,段階,段階の名前,確認者,確認日\nPerson Dual,Organization A,Invoice Entry,3,一人で実施,Person Viewer,${assessmentRow?.assessed_at}\n`,
		);
		const hiddenCsv = await fetchRoute(
			"/api/skill-assessments/export?organizationId=organization-b",
		);
		const hiddenCsvBytes = new Uint8Array(await hiddenCsv.arrayBuffer());
		expect([...hiddenCsvBytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
		expect(new TextDecoder().decode(hiddenCsvBytes.slice(3))).toBe(
			"社員名,組織,スキル,段階,段階の名前,確認者,確認日\n",
		);
		expect((await fetchRoute("/api/skills/skill-other")).status).toBe(404);
		expect(
			(
				await worker.fetch(request("/api/skills"), {
					DB: database(),
					FEATURE_FLAGS: "manual",
					viewerResolver: async () => viewer,
				})
			).status,
		).toBe(404);
	}, 120000);

	it("allows a sharer without management permission to answer questions", async () => {
		const sharer = {
			...viewer,
			userId: "person-dual",
			roleIds: [],
			userOrganizationPositions: [
				{
					userId: "person-dual",
					organizationId: "organization-a",
					positionId: "junior",
				},
			],
		} as unknown as User;
		const response = await fetchRoute(
			"/api/manuals/manual-invoice/questions",
			"GET",
			undefined,
			sharer,
		);
		expect(response.status).toBe(200);
		const questionBody = await bodyOf(response);
		questionBody.questions = sorted(
			questionBody.questions as JsonRecord[],
			"manualQuestionId",
		);
		const expectedSharerQuestions = sorted(
			[
				{
					manualQuestionId: createdQuestionId,
					manualId: "manual-invoice",
					manualName: "Invoice Entry",
					manualVersionNumber: 2,
					stepNumber: 1,
					stepTitle: "Open the invoice form",
					questionText: "How?",
					askedByUserId: "person-viewer",
					askedByUserName: "Person Viewer",
					askedAt: createdQuestionAskedAt,
					answer: {
						answerText: "Use the form.",
						answeredByUserName: "Person Viewer",
						answeredAt: createdQuestionAnsweredAt,
					},
					canAnswer: true,
				},
				{
					manualQuestionId: "question-answered",
					manualId: "manual-invoice",
					manualName: "Invoice Entry",
					manualVersionNumber: 2,
					stepNumber: 2,
					stepTitle: "Submit the invoice",
					questionText: "What is the limit?",
					askedByUserId: "person-viewer",
					askedByUserName: "Person Viewer",
					askedAt: "2026-12-29T12:01:00.000Z",
					answer: {
						answerText: "The limit is documented.",
						answeredByUserName: "Person Dual",
						answeredAt: "2026-12-29T12:02:00.000Z",
					},
					canAnswer: true,
				},
				{
					manualQuestionId: "question-open",
					manualId: "manual-invoice",
					manualName: "Invoice Entry",
					manualVersionNumber: 2,
					stepNumber: 1,
					stepTitle: "Open the invoice form",
					questionText: "Where is the form?",
					askedByUserId: "person-dual",
					askedByUserName: "Person Dual",
					askedAt: "2026-12-29T12:00:00.000Z",
					answer: null,
					canAnswer: true,
				},
			],
			"manualQuestionId",
		);
		expect(questionBody).toEqual({ questions: expectedSharerQuestions });
		const unanswered = await fetchRoute(
			"/api/manual-questions?status=unanswered",
			"GET",
			undefined,
			sharer,
		);
		expect(unanswered.status).toBe(200);
		expect(await bodyOf(unanswered)).toEqual({
			questions: [
				{
					manualQuestionId: "question-open",
					manualId: "manual-invoice",
					manualName: "Invoice Entry",
					manualVersionNumber: 2,
					stepNumber: 1,
					stepTitle: "Open the invoice form",
					questionText: "Where is the form?",
					askedByUserId: "person-dual",
					askedByUserName: "Person Dual",
					askedAt: "2026-12-29T12:00:00.000Z",
					answer: null,
					canAnswer: true,
				},
			],
		});
		const answer = await fetchRoute(
			"/api/manual-questions/question-open/answer",
			"POST",
			{ answerText: "Shared answer." },
			sharer,
		);
		expect(answer.status).toBe(200);
		expect(await answer.json()).toEqual({});
		const answeredAt = await database()
			.prepare(
				"SELECT answered_at FROM manual_questions WHERE manual_question_id = ?",
			)
			.bind("question-open")
			.first<{ answered_at: string }>();
		const afterAnswer = await bodyOf(
			await fetchRoute("/api/manuals/manual-invoice/questions"),
		);
		expect(
			(afterAnswer.questions as JsonRecord[]).find(
				(question) => question.manualQuestionId === "question-open",
			),
		).toEqual({
			manualQuestionId: "question-open",
			manualId: "manual-invoice",
			manualName: "Invoice Entry",
			manualVersionNumber: 2,
			stepNumber: 1,
			stepTitle: "Open the invoice form",
			questionText: "Where is the form?",
			askedByUserId: "person-dual",
			askedByUserName: "Person Dual",
			askedAt: "2026-12-29T12:00:00.000Z",
			answer: {
				answerText: "Shared answer.",
				answeredByUserName: "Person Dual",
				answeredAt: answeredAt?.answered_at,
			},
			canAnswer: true,
		});
	});

	it("creates one delivery for concurrent sharing requests", async () => {
		const responses = await Promise.all([
			fetchRoute("/api/skills/skill-invoice/sharing-requests", "POST", {
				recipientUserId: "person-dual",
			}),
			fetchRoute("/api/skills/skill-invoice/sharing-requests", "POST", {
				recipientUserId: "person-dual",
			}),
		]);
		expect(responses.map((response) => response.status).sort()).toEqual([
			201, 409,
		]);
		const createdResponse = responses.find(
			(response) => response.status === 201,
		);
		const conflictResponse = responses.find(
			(response) => response.status === 409,
		);
		expect(createdResponse).toBeDefined();
		expect(conflictResponse).toBeDefined();
		const createdBody = await bodyOf(createdResponse as Response);
		expect(Object.keys(createdBody)).toEqual(["skillSharingRequestId"]);
		expect(typeof createdBody.skillSharingRequestId).toBe("string");
		expect(await bodyOf(conflictResponse as Response)).toEqual({
			error: "conflict",
		});

		const requests = await database()
			.prepare(
				"SELECT work_sharing_request_id FROM work_sharing_requests WHERE recipient_user_id = ? AND work_id = ? AND work_sharing_request_id != ?",
			)
			.bind("person-dual", "work-one", "work-request-ended")
			.all();
		expect(requests.results).toHaveLength(1);
	}, 120000);

	it("does not replace a missing referenced user name with an id", async () => {
		await sql(
			"INSERT INTO manual_questions (manual_question_id, tenant_id, manual_id, manual_version_number, step_number, asked_by_user_id, question_text, asked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			"question-missing-user",
			"tenant-a",
			"manual-invoice",
			2,
			1,
			"person-other-tenant",
			"Question from an unknown user",
			"2026-12-30T00:00:00.000Z",
		);
		await expect(
			fetchRoute("/api/manuals/manual-invoice/questions"),
		).rejects.toThrow();
	});

	it("keeps list and CSV query counts bounded for a larger tenant", async () => {
		for (let personNumber = 1; personNumber <= 28; personNumber += 1)
			await sql(
				"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
				`bulk-person-${personNumber}`,
				"tenant-a",
				`Bulk Person ${personNumber}`,
				`bulk-${personNumber}@example.test`,
				"unused",
				"active",
			);
		for (let personNumber = 1; personNumber <= 28; personNumber += 1) {
			await sql(
				"INSERT INTO user_organization_positions (user_id, organization_id, position_id) VALUES (?, ?, ?)",
				`bulk-person-${personNumber}`,
				"organization-a",
				"junior",
			);
			await sql(
				"INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)",
				`bulk-person-${personNumber}`,
				"organization-a",
			);
			await sql(
				"INSERT INTO recordings (recording_id, recorder_user_id, started_at, recording_status) VALUES (?, ?, ?, ?)",
				`bulk-recording-${personNumber}`,
				`bulk-person-${personNumber}`,
				"2026-12-30T01:00:00.000Z",
				"stopped",
			);
			await sql(
				"INSERT INTO work_occurrences (work_id, recording_id, worker_user_id, start_offset_seconds, end_offset_seconds) VALUES (?, ?, ?, ?, ?)",
				"work-one",
				`bulk-recording-${personNumber}`,
				`bulk-person-${personNumber}`,
				0,
				40,
			);
			await sql(
				"INSERT INTO skill_assessments (skill_assessment_id, tenant_id, skill_id, assessed_user_id, assessor_user_id, assessment_kind, skill_level, comment_text, assessed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
				`bulk-assessment-${personNumber}`,
				"tenant-a",
				"skill-invoice",
				`bulk-person-${personNumber}`,
				"person-viewer",
				"supervisorConfirmation",
				2,
				"bulk",
				"2026-12-30T02:00:00.000Z",
			);
		}
		for (let skillNumber = 1; skillNumber <= 18; skillNumber += 1)
			await sql(
				"INSERT INTO skills (skill_id, tenant_id, normalized_skill_name, skill_name, created_by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
				`bulk-skill-${skillNumber}`,
				"tenant-a",
				`bulk skill ${skillNumber}`,
				`Bulk Skill ${skillNumber}`,
				"person-viewer",
				"2026-12-30T00:00:00.000Z",
			);
		let executions = 0;
		const executionCache = new Map<string, Promise<unknown>>();
		const countStatement = (
			statement: ReturnType<D1SkillDatabase["prepare"]>,
			key: string,
		): ReturnType<D1SkillDatabase["prepare"]> =>
			new Proxy(statement, {
				get(target, property, receiver) {
					if (property === "bind")
						return (...args: unknown[]) =>
							countStatement(
								target.bind(...args),
								`${key}|${JSON.stringify(args)}`,
							);
					if (["run", "all", "first", "raw"].includes(String(property)))
						return (...args: unknown[]) => {
							executions += 1;
							const cacheKey = `${key}|${String(property)}|${JSON.stringify(args)}`;
							const cached = executionCache.get(cacheKey);
							if (cached !== undefined) return cached;
							const execution = Promise.resolve(
								Reflect.get(target, property, target)(...args),
							);
							executionCache.set(cacheKey, execution);
							return execution;
						};
					return Reflect.get(target, property, receiver);
				},
			});
		const countedDatabase = new Proxy(database(), {
			get(target, property, receiver) {
				if (property === "prepare")
					return (query: string) =>
						countStatement(target.prepare(query), query);
				if (property === "batch")
					return (statements: ReturnType<D1SkillDatabase["prepare"]>[]) => {
						executions += statements.length;
						return target.batch(statements);
					};
				return Reflect.get(target, property, receiver);
			},
		}) as D1SkillDatabase;
		const listResponse = await fetchRoute(
			"/api/skills",
			"GET",
			undefined,
			viewer,
			countedDatabase,
		);
		const listQueries = executions;
		executions = 0;
		const detailResponse = await fetchRoute(
			"/api/skills/skill-invoice",
			"GET",
			undefined,
			viewer,
			countedDatabase,
		);
		const detailQueries = executions;
		executions = 0;
		const personResponse = await fetchRoute(
			"/api/users/person-viewer/skills",
			"GET",
			undefined,
			viewer,
			countedDatabase,
		);
		const personQueries = executions;
		executions = 0;
		const csvResponse = await fetchRoute(
			"/api/skill-assessments/export",
			"GET",
			undefined,
			viewer,
			countedDatabase,
		);
		const csvQueries = executions;
		const csvText = await csvResponse.text();
		const listBody = await bodyOf(listResponse);
		expect.soft(listResponse.status).toBe(200);
		expect
			.soft((listBody.people as JsonRecord[]).length)
			.toBeGreaterThanOrEqual(30);
		expect
			.soft((listBody.skills as JsonRecord[]).length)
			.toBeGreaterThanOrEqual(20);
		expect.soft(detailResponse.status).toBe(200);
		expect.soft(personResponse.status).toBe(200);
		expect.soft(csvResponse.status).toBe(200);
		expect.soft(csvText).toContain("Bulk Person 1");
		console.log({ listQueries, detailQueries, personQueries, csvQueries });
		expect.soft(listQueries).toBeLessThanOrEqual(30);
		expect.soft(detailQueries).toBeLessThanOrEqual(30);
		expect.soft(personQueries).toBeLessThanOrEqual(30);
		expect.soft(csvQueries).toBeLessThanOrEqual(30);
	}, 120000);
});
