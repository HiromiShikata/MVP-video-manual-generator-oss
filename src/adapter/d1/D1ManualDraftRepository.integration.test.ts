import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { ManualDraft } from "../../domain/manual/ManualDraft";
import type {
	ManualDraftId,
	TenantId,
	UserId,
	WorkNoteId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { D1Database } from "./D1Database";
import { D1ManualDraftRepository } from "./D1ManualDraftRepository";
import type { ManualDocumentStore } from "../../usecase/manual/manualPorts";

const persistDirectory = mkdtempSync(join(tmpdir(), "d1-manual-draft-"));
const migrationsDirectory = join(process.cwd(), "migrations");
const migrationFiles = readdirSync(migrationsDirectory)
	.filter((fileName) => fileName.endsWith(".sql"))
	.sort();

type Proxy = PlatformProxy<{ DB: D1Database }>;
let proxy: Proxy;
const tenantId = "tenant-draft-1" as TenantId;
const otherTenantId = "tenant-draft-2" as TenantId;
const userId = "user-draft-1" as UserId;
const at = (value: string) => value as UtcIso8601;
const documentStore: ManualDocumentStore = {
	saveManualDocument: async () => {},
	findManualDocument: async () => null,
};

const runSql = async (sql: string) => {
	const database = proxy.env.DB;
	if (database.batch === undefined)
		throw new Error("D1 batch is not available in the test database");
	await database.batch(
		sql
			.split(";")
			.map((part) => part.trim())
			.filter((part) => part.length > 0)
			.map((statement) => database.prepare(statement)),
	);
};

const applyMigrations = async (database: D1Database, fileNames: string[]) => {
	const statements = fileNames.flatMap((fileName) =>
		readFileSync(join(migrationsDirectory, fileName), "utf8")
			.split(";")
			.map((part) => part.trim())
			.filter((part) => part.length > 0),
	);
	const isPragma = (statement: string) => /^PRAGMA\b/i.test(statement);
	for (const statement of statements.filter(isPragma))
		await database.prepare(statement).run();
	if (database.batch === undefined)
		throw new Error("D1 batch is not available in the test database");
	await database.batch(
		statements
			.filter((statement) => !isPragma(statement))
			.map((statement) => database.prepare(statement)),
	);
};

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Database }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	await applyMigrations(proxy.env.DB, migrationFiles);
	await runSql(`
		INSERT INTO tenants (tenant_id, tenant_name) VALUES ('${tenantId}', 'Tenant'), ('${otherTenantId}', 'Other');
		INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES
			('${userId}', '${tenantId}', 'User', 'draft-user-1@example.test', 'hash', 'active');
	`);
});

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

const draft = (
	manualDraftId: string,
	overrides: Partial<ManualDraft> = {},
): ManualDraft => ({
	manualDraftId: manualDraftId as ManualDraftId,
	workId: "work-draft-1",
	tenantId,
	createdByUserId: userId,
	createdAt: at("2026-12-20T01:00:00.000Z"),
	publishedAt: null,
	prerequisites: [],
	steps: [
		{
			stepNumber: 1,
			stepTitle: "Open the sample sheet",
			stepBody: "Open the sample sheet from the shared folder.",
			citedWorkNoteIds: [
				"note-draft-1" as WorkNoteId,
				"note-draft-2" as WorkNoteId,
			],
		},
		{
			stepNumber: 2,
			stepTitle: "Save the sample sheet",
			stepBody: "Save the sample sheet with the sample name.",
			citedWorkNoteIds: ["note-draft-2" as WorkNoteId],
		},
	],
	completionCriteria: ["The sample sheet is saved."],
	status: "draft",
	...overrides,
});

describe("D1ManualDraftRepository", () => {
	it("round-trips a draft with its steps and cited work notes", async () => {
		const repository = new D1ManualDraftRepository(proxy.env.DB, documentStore);
		const saved = draft("draft-round-trip");
		await repository.saveManualDraft({ manualDraft: saved });
		const found = await repository.findManualDraftById({
			tenantId,
			manualDraftId: saved.manualDraftId,
		});
		expect(found).toEqual({
			...saved,
			steps: saved.steps.map((step) => ({
				...step,
				citedWorkNoteIds: [...step.citedWorkNoteIds].sort(),
			})),
		});
	});

	it("replaces steps and citations when an unpublished draft is saved again", async () => {
		const repository = new D1ManualDraftRepository(proxy.env.DB, documentStore);
		const edited = draft("draft-resave", {
			prerequisites: ["A sample sheet is open."],
			steps: [
				{
					stepNumber: 1,
					stepTitle: "Save the sample sheet",
					stepBody: "Save the sample sheet with the sample name.",
					citedWorkNoteIds: ["note-draft-2" as WorkNoteId],
				},
			],
		});
		await repository.saveManualDraft({ manualDraft: draft("draft-resave") });
		await repository.saveManualDraft({ manualDraft: edited });
		const found = await repository.findManualDraftById({
			tenantId,
			manualDraftId: edited.manualDraftId,
		});
		expect(found?.steps).toEqual(edited.steps);
		expect(found?.prerequisites).toEqual(["A sample sheet is open."]);
	});

	it("lists drafts of one work and hides drafts of another tenant", async () => {
		const repository = new D1ManualDraftRepository(proxy.env.DB, documentStore);
		await repository.saveManualDraft({
			manualDraft: draft("draft-other-tenant", { tenantId: otherTenantId }),
		});
		const listed = await repository.listManualDraftsByWork({
			tenantId,
			workId: "work-draft-1",
		});
		expect(listed.map((item) => item.manualDraftId)).not.toContain(
			"draft-other-tenant",
		);
		expect(
			await repository.findManualDraftById({
				tenantId,
				manualDraftId: "draft-other-tenant" as ManualDraftId,
			}),
		).toBeNull();
	});

	it("lists the steps of a draft published as a manual version", async () => {
		const repository = new D1ManualDraftRepository(proxy.env.DB, documentStore);
		await repository.saveManualDraft({ manualDraft: draft("draft-published") });
		await runSql(`
			UPDATE manual_drafts SET published_at = '2026-12-21T00:00:00.000Z',
				published_manual_id = 'manual-draft-published', published_manual_version_number = 1
			WHERE manual_draft_id = 'draft-published';
		`);
		const steps = await repository.listPublishedNoteBasedManualSteps({
			tenantId,
		});
		expect(steps).toEqual([
			{
				tenantId,
				manualId: "manual-draft-published",
				manualVersionNumber: 1,
				stepNumber: 1,
				stepTitle: "Open the sample sheet",
				workId: "work-draft-1",
			},
			{
				tenantId,
				manualId: "manual-draft-published",
				manualVersionNumber: 1,
				stepNumber: 2,
				stepTitle: "Save the sample sheet",
				workId: "work-draft-1",
			},
		]);
	});
});
