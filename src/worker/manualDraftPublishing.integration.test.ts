import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy, type PlatformProxy } from "wrangler";
import type { D1Database, D1Statement } from "../adapter/d1/D1Database";
import type { User } from "../domain/user/User";
import worker from "./index";

type StoredObject = { text(): Promise<string> };
class FakeBucket {
	private readonly objects = new Map<string, string>();

	async put(key: string, value: string): Promise<void> {
		this.objects.set(key, value);
	}

	async get(key: string): Promise<StoredObject | null> {
		const value = this.objects.get(key);
		return value === undefined ? null : { text: async () => value };
	}
}

type Proxy = PlatformProxy<{ DB: D1Database }>;
const persistDirectory = mkdtempSync(
	join(tmpdir(), "manual-publish-integration-"),
);
const migrationDirectory = join(process.cwd(), "migrations");
let proxy: Proxy;
const recordings = new FakeBucket();
const viewer = (userId: string, tenantId = "tenant-1") =>
	({
		userId,
		tenantId,
		displayName: userId,
		loginEmail: `${userId}@example.test`,
		roleIds: [],
		userOrganizationPositions: [],
		userOrganizations: [],
		accountStatus: "active",
	}) as unknown as User;

const applyMigrations = async () => {
	const statements = readdirSync(migrationDirectory)
		.filter((fileName) => fileName.endsWith(".sql"))
		.sort()
		.flatMap((fileName) =>
			readFileSync(join(migrationDirectory, fileName), "utf8")
				.split(";")
				.map((statement) => statement.trim())
				.filter(Boolean),
		);
	const pragmaStatements = statements.filter((statement) =>
		/^PRAGMA/i.test(statement),
	);
	for (const statement of pragmaStatements)
		await proxy.env.DB.prepare(statement).run();
	if (proxy.env.DB.batch === undefined)
		throw new Error("D1 batch is unavailable");
	await proxy.env.DB.batch(
		statements
			.filter((statement) => !/^PRAGMA/i.test(statement))
			.map((statement) => proxy.env.DB.prepare(statement)),
	);
};

const seed = async () => {
	if (proxy.env.DB.batch === undefined)
		throw new Error("D1 batch is unavailable");
	await proxy.env.DB.batch([
		proxy.env.DB.prepare(
			"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?), (?, ?)",
		).bind("tenant-1", "Tenant 1", "tenant-2", "Tenant 2"),
		proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)",
		).bind(
			"creator",
			"tenant-1",
			"Creator",
			"creator@example.test",
			"hash",
			"active",
			"same-tenant",
			"tenant-1",
			"Same Tenant",
			"same@example.test",
			"hash",
			"active",
			"other-tenant",
			"tenant-2",
			"Other Tenant",
			"other@example.test",
			"hash",
			"active",
		),
		proxy.env.DB.prepare(
			"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
		).bind("analysis-1", "tenant-1", "2026-12-31T00:00:00.000Z", 3),
		proxy.env.DB.prepare(
			"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
		).bind("work-1", "analysis-1", "Sample work", 1, 60),
		proxy.env.DB.prepare(
			"INSERT INTO work_notes (work_note_id, work_id, tenant_id, author_user_id, input_kind, note_text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?)",
		).bind(
			"note-1",
			"work-1",
			"tenant-1",
			"creator",
			"text",
			"Open the sample sheet",
			"2026-12-31T00:00:00.000Z",
			"note-2",
			"work-1",
			"tenant-1",
			"creator",
			"text",
			"Save the sample sheet",
			"2026-12-31T00:00:01.000Z",
		),
		proxy.env.DB.prepare(
			"INSERT INTO manual_drafts (manual_draft_id, tenant_id, work_id, created_by_user_id, created_at, published_at, prerequisites, completion_criteria) VALUES (?, ?, ?, ?, ?, NULL, ?, ?), (?, ?, ?, ?, ?, NULL, ?, ?)",
		).bind(
			"draft-1",
			"tenant-1",
			"work-1",
			"creator",
			"2026-12-31T00:01:00.000Z",
			JSON.stringify([]),
			JSON.stringify(["Saved"]),
			"draft-2",
			"tenant-1",
			"work-1",
			"creator",
			"2026-12-31T00:02:00.000Z",
			JSON.stringify([]),
			JSON.stringify(["Saved again"]),
		),
		proxy.env.DB.prepare(
			"INSERT INTO manual_draft_steps (manual_draft_id, step_number, step_title, step_body) VALUES (?, ?, ?, ?), (?, ?, ?, ?), (?, ?, ?, ?)",
		).bind(
			"draft-1",
			1,
			"Open",
			"Open the sheet",
			"draft-1",
			2,
			"Save",
			"Save the sheet",
			"draft-2",
			1,
			"Review",
			"Review the sheet",
		),
		proxy.env.DB.prepare(
			"INSERT INTO manual_draft_step_work_notes (manual_draft_id, step_number, work_note_id) VALUES (?, ?, ?), (?, ?, ?), (?, ?, ?)",
		).bind(
			"draft-1",
			1,
			"note-1",
			"draft-1",
			2,
			"note-2",
			"draft-2",
			1,
			"note-1",
		),
	]);
	const additionalStatements: D1Statement[] = [];
	for (const manualDraftId of [
		"draft-3",
		"draft-4",
		"draft-5",
		"draft-6",
		"draft-7",
		"draft-8",
		"draft-9",
	]) {
		additionalStatements.push(
			proxy.env.DB.prepare(
				"INSERT INTO manual_drafts (manual_draft_id, tenant_id, work_id, created_by_user_id, created_at, published_at, prerequisites, completion_criteria) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)",
			).bind(
				manualDraftId,
				"tenant-1",
				"work-1",
				"creator",
				"2026-12-31T00:03:00.000Z",
				JSON.stringify([]),
				JSON.stringify([manualDraftId]),
			),
		);
		additionalStatements.push(
			proxy.env.DB.prepare(
				"INSERT INTO manual_draft_steps (manual_draft_id, step_number, step_title, step_body) VALUES (?, ?, ?, ?)",
			).bind(manualDraftId, 1, "Review", "Review the sheet"),
		);
		additionalStatements.push(
			proxy.env.DB.prepare(
				"INSERT INTO manual_draft_step_work_notes (manual_draft_id, step_number, work_note_id) VALUES (?, ?, ?)",
			).bind(manualDraftId, 1, "note-1"),
		);
		if (manualDraftId === "draft-4")
			additionalStatements.push(
				proxy.env.DB.prepare(
					"INSERT INTO manual_draft_steps (manual_draft_id, step_number, step_title, step_body) VALUES (?, ?, ?, ?)",
				).bind(manualDraftId, 2, "Save", "Save the sheet"),
			);
		if (manualDraftId === "draft-4")
			additionalStatements.push(
				proxy.env.DB.prepare(
					"INSERT INTO manual_draft_step_work_notes (manual_draft_id, step_number, work_note_id) VALUES (?, ?, ?)",
				).bind(manualDraftId, 2, "note-2"),
			);
	}
	await proxy.env.DB.batch(additionalStatements);
};

beforeAll(async () => {
	proxy = await getPlatformProxy<{ DB: D1Database }>({
		environment: "staging",
		persist: { path: persistDirectory },
	});
	await applyMigrations();
	await seed();
}, 120000);

afterAll(async () => {
	await proxy.dispose();
	rmSync(persistDirectory, { recursive: true, force: true });
});

const call = (
	path: string,
	options: {
		method?: string;
		body?: unknown;
		viewer?: User | null;
		database?: D1Database;
	} = {},
) =>
	worker.fetch(
		new Request(`https://example.test${path}`, {
			method: options.method ?? "GET",
			headers:
				options.body === undefined
					? undefined
					: { "content-type": "application/json" },
			body:
				options.body === undefined ? undefined : JSON.stringify(options.body),
		}),
		{
			DB: (options.database ?? proxy.env.DB) as never,
			RECORDINGS: recordings,
			FEATURE_FLAGS: "manual,work-note,work-list,skill-map",
			viewerResolver: async () =>
				options.viewer === undefined ? viewer("creator") : options.viewer,
		},
	);

describe("manual draft publishing through the worker", () => {
	it("returns 404 and writes nothing for a non-creator, including a same-tenant shareKnowledge user", async () => {
		const before = await proxy.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM manuals",
		).first<{ count: number }>();
		for (const user of [
			viewer("same-tenant"),
			viewer("other-tenant", "tenant-2"),
		]) {
			const response = await call("/api/manual-drafts/draft-1/publish", {
				method: "POST",
				viewer: user,
			});
			expect(response.status).toBe(404);
		}
		const after = await proxy.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM manuals",
		).first<{ count: number }>();
		expect(after?.count).toBe(before?.count);
	});

	it("adds the next version to a manual that the work got from a recording", async () => {
		await proxy.env.DB.batch?.([
			proxy.env.DB.prepare(
				"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
			).bind("work-2", "analysis-1", "Recorded work", 1, 60),
			proxy.env.DB.prepare(
				"INSERT INTO manuals (manual_id, work_id, voice_reuse_allowed) VALUES (?, ?, 0)",
			).bind("recorded-manual", "work-2"),
			proxy.env.DB.prepare(
				"INSERT INTO manual_versions (manual_id, manual_version_number, created_at, artifact_kinds) VALUES (?, 1, ?, ?)",
			).bind("recorded-manual", "2026-12-31T00:00:00.000Z", '["document"]'),
			proxy.env.DB.prepare(
				"INSERT INTO manual_drafts (manual_draft_id, tenant_id, work_id, created_by_user_id, created_at, published_at, prerequisites, completion_criteria) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)",
			).bind(
				"draft-recorded",
				"tenant-1",
				"work-2",
				"creator",
				"2026-12-31T00:04:00.000Z",
				"[]",
				'["Saved"]',
			),
			proxy.env.DB.prepare(
				"INSERT INTO manual_draft_steps (manual_draft_id, step_number, step_title, step_body) VALUES (?, 1, ?, ?)",
			).bind("draft-recorded", "Review", "Review the sheet"),
		]);
		const response = await call("/api/manual-drafts/draft-recorded/publish", {
			method: "POST",
		});
		expect(await response.json()).toEqual({
			manualId: "recorded-manual",
			manualVersionNumber: 2,
		});
		const manuals = await proxy.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM manuals WHERE work_id = ?",
		)
			.bind("work-2")
			.first<{ count: number }>();
		expect(manuals?.count).toBe(1);
	});

	it("creates version 1 first and version 2 for a later draft of the same work", async () => {
		const first = await call("/api/manual-drafts/draft-1/publish", {
			method: "POST",
		});
		expect(first.status).toBe(201);
		const firstBody = await first.json();
		expect(firstBody).toMatchObject({ manualVersionNumber: 1 });
		const second = await call("/api/manual-drafts/draft-2/publish", {
			method: "POST",
		});
		expect(second.status).toBe(201);
		expect(await second.json()).toMatchObject({
			manualId: firstBody.manualId,
			manualVersionNumber: 2,
		});
	});

	it("links every cited draft note to the published version", async () => {
		const response = await call("/api/manual-drafts/draft-4/publish", {
			method: "POST",
		});
		expect(response.status).toBe(201);
		const body = (await response.json()) as {
			manualId: string;
			manualVersionNumber: number;
		};
		const links = await proxy.env.DB.prepare(
			"SELECT work_note_id FROM manual_version_work_notes WHERE manual_id = ? AND manual_version_number = ? ORDER BY work_note_id",
		)
			.bind(body.manualId, body.manualVersionNumber)
			.all<{ work_note_id: string }>();
		expect(links.results.map((link) => link.work_note_id)).toEqual([
			"note-1",
			"note-2",
		]);
	});

	it("returns the original version on a second publish without creating another version", async () => {
		const first = await call("/api/manual-drafts/draft-5/publish", {
			method: "POST",
		});
		const before = await proxy.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM manual_versions",
		).first<{ count: number }>();
		const second = await call("/api/manual-drafts/draft-5/publish", {
			method: "POST",
		});
		expect(second.status).toBe(201);
		expect(await second.json()).toEqual(await first.json());
		const after = await proxy.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM manual_versions",
		).first<{ count: number }>();
		expect(after?.count).toBe(before?.count);
	});

	it("creates exactly one version for two concurrent publishes", async () => {
		const before = await proxy.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM manual_versions WHERE manual_id IN (SELECT manual_id FROM manuals WHERE work_id = ?)",
		)
			.bind("work-1")
			.first<{ count: number }>();
		const responses = await Promise.all([
			call("/api/manual-drafts/draft-3/publish", { method: "POST" }),
			call("/api/manual-drafts/draft-3/publish", { method: "POST" }),
		]);
		expect(responses.map((response) => response.status)).toEqual([201, 201]);
		expect(await responses[0]?.json()).toEqual(await responses[1]?.json());
		const after = await proxy.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM manual_versions WHERE manual_id IN (SELECT manual_id FROM manuals WHERE work_id = ?)",
		)
			.bind("work-1")
			.first<{ count: number }>();
		expect(after?.count).toBe((before?.count ?? 0) + 1);
	});

	it("keeps a failed batch unpublished and permits a later retry", async () => {
		let failed = false;
		const database: D1Database = {
			prepare: proxy.env.DB.prepare.bind(proxy.env.DB),
			batch: async (statements) => {
				if (!failed) {
					failed = true;
					throw new Error("forced batch failure");
				}
				return proxy.env.DB.batch?.(statements);
			},
		};
		await expect(
			call("/api/manual-drafts/draft-6/publish", { method: "POST", database }),
		).rejects.toThrow("manual draft publishing failed");
		const unpublished = await proxy.env.DB.prepare(
			"SELECT published_at FROM manual_drafts WHERE manual_draft_id = ?",
		)
			.bind("draft-6")
			.first<{ published_at: string | null }>();
		expect(unpublished?.published_at).toBeNull();
		const response = await call("/api/manual-drafts/draft-6/publish", {
			method: "POST",
		});
		expect(response.status).toBe(201);
	});

	it("lists and details the published manual with null image URLs", async () => {
		const published = await call("/api/manual-drafts/draft-7/publish", {
			method: "POST",
		});
		const publishedBody = (await published.json()) as { manualId: string };
		const list = await call("/api/manuals", { viewer: viewer("creator") });
		expect(list.status).toBe(200);
		const detail = await call(`/api/manuals/${publishedBody.manualId}`, {
			viewer: viewer("creator"),
		});
		expect(detail.status).toBe(200);
		const body = (await detail.json()) as {
			document: { steps: Array<{ sceneImageUrl: string | null }> };
		};
		expect(body.document.steps[0]?.sceneImageUrl).toBeNull();
	});

	it("supports reading, step questions, usage records, and inquiry drafting", async () => {
		const published = await call("/api/manual-drafts/draft-8/publish", {
			method: "POST",
		});
		const publishedBody = (await published.json()) as {
			manualId: string;
			manualVersionNumber: number;
		};
		const inquiryResponse = await call("/api/inquiries", {
			method: "POST",
			body: { inquiryText: "How do I use this manual?" },
		});
		const inquiryBody = (await inquiryResponse.json()) as {
			inquiry: { inquiryId: string };
		};
		const responses = await Promise.all([
			call(
				`/api/manuals/${publishedBody.manualId}/versions/${publishedBody.manualVersionNumber}/readings`,
				{ method: "POST" },
			),
			call(`/api/manuals/${publishedBody.manualId}/questions`, {
				method: "POST",
				body: {
					manualVersionNumber: publishedBody.manualVersionNumber,
					stepNumber: 1,
					questionText: "How?",
				},
			}),
			call(
				`/api/manuals/${publishedBody.manualId}/versions/${publishedBody.manualVersionNumber}/usages`,
				{
					method: "POST",
					body: { usageResult: "completed", stuckStepNumber: null },
				},
			),
			call(`/api/inquiries/${inquiryBody.inquiry.inquiryId}/reply-drafts`, {
				method: "POST",
				body: { replyText: "Use the published step." },
			}),
		]);
		expect(responses.map((response) => response.status)).toEqual([
			201, 201, 201, 201,
		]);
	});

	it("does not count work notes as recorded performances", async () => {
		const response = await call("/api/works");
		expect(response.status).toBe(200);
		const body = (await response.json()) as {
			status: "analyzed";
			analyzedRecordingDayCount: number;
		};
		expect(body.status).toBe("analyzed");
		expect(body.analyzedRecordingDayCount).toBe(3);
	});
});
