import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PlatformProxy } from "wrangler";
import type { D1Database, D1Statement } from "../adapter/d1/D1Database";
import { createD1TestProxy } from "../adapter/d1/testing/D1TestDatabase";
import type { User } from "../domain/user/User";
import worker from "./index";

type StoredObject = { text(): Promise<string> };

class FakeBucket {
	private readonly objects = new Map<string, string>();
	private putGate: {
		arrivals: number;
		open: Promise<void>;
		resolve: () => void;
	} | null = null;
	private shouldFailNextPut = false;

	enableFirstTwoPutGate(): void {
		let resolveGate: () => void = () => undefined;
		const open = new Promise<void>((resolve) => {
			resolveGate = resolve;
		});
		this.putGate = { arrivals: 0, open, resolve: resolveGate };
	}

	failNextPut(): void {
		this.shouldFailNextPut = true;
	}

	async put(key: string, value: string): Promise<void> {
		if (this.shouldFailNextPut) {
			this.shouldFailNextPut = false;
			throw new Error("forced document storage failure");
		}
		const gate = this.putGate;
		if (gate !== null) {
			gate.arrivals += 1;
			if (gate.arrivals === 2) gate.resolve();
			await gate.open;
			if (gate.arrivals >= 2) this.putGate = null;
		}
		this.objects.set(key, value);
	}

	async get(key: string): Promise<StoredObject | null> {
		const value = this.objects.get(key);
		return value === undefined ? null : { text: async () => value };
	}
}

type Proxy = PlatformProxy<{ DB: D1Database }>;
let proxy: Proxy;
const recordings = new FakeBucket();
const viewer = (userId: string): User =>
	({
		userId,
		tenantId: "tenant-1",
		displayName: userId,
		loginEmail: `${userId}@example.test`,
		roleIds: [],
		userOrganizationPositions: [],
		userOrganizations: [],
		accountStatus: "active",
	}) as unknown as User;

const draftStatements = (input: {
	draftId: string;
	workId: string;
	criteria: string;
	steps: Array<{ title: string; body: string; noteId: string }>;
}): D1Statement[] => [
	proxy.env.DB.prepare(
		"INSERT INTO manual_drafts (manual_draft_id, tenant_id, work_id, created_by_user_id, created_at, published_at, prerequisites, completion_criteria) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)",
	).bind(
		input.draftId,
		"tenant-1",
		input.workId,
		"creator",
		`2027-01-01T00:00:00.000Z`,
		JSON.stringify([]),
		JSON.stringify([input.criteria]),
	),
	...input.steps.flatMap((step, index) => [
		proxy.env.DB.prepare(
			"INSERT INTO manual_draft_steps (manual_draft_id, step_number, step_title, step_body) VALUES (?, ?, ?, ?)",
		).bind(input.draftId, index + 1, step.title, step.body),
		proxy.env.DB.prepare(
			"INSERT INTO manual_draft_step_work_notes (manual_draft_id, step_number, work_note_id) VALUES (?, ?, ?)",
		).bind(input.draftId, index + 1, step.noteId),
	]),
];

const seed = async () => {
	if (proxy.env.DB.batch === undefined)
		throw new Error("D1 batch is unavailable");
	const statements: D1Statement[] = [
		proxy.env.DB.prepare(
			"INSERT INTO tenants (tenant_id, tenant_name) VALUES (?, ?)",
		).bind("tenant-1", "Invented Tenant"),
		proxy.env.DB.prepare(
			"INSERT INTO users (user_id, tenant_id, display_name, login_email, password_hash, account_status) VALUES (?, ?, ?, ?, ?, ?)",
		).bind(
			"creator",
			"tenant-1",
			"Invented Creator",
			"creator@example.test",
			"hash",
			"active",
		),
		proxy.env.DB.prepare(
			"INSERT INTO work_analyses (work_analysis_id, tenant_id, analyzed_at, analyzed_recording_day_count) VALUES (?, ?, ?, ?)",
		).bind("analysis-1", "tenant-1", "2027-01-01T00:00:00.000Z", 3),
	];
	const workIds = [
		"work-race",
		"work-existing-manual",
		"work-put-retry",
		"work-batch-retry",
		"work-idempotent",
		"work-duplicate-note",
	];
	for (const workId of workIds) {
		statements.push(
			proxy.env.DB.prepare(
				"INSERT INTO works (work_id, work_analysis_id, work_name, daily_occurrence_count, daily_time_spent_seconds) VALUES (?, ?, ?, ?, ?)",
			).bind(workId, "analysis-1", `Invented ${workId}`, 1, 60),
			proxy.env.DB.prepare(
				"INSERT INTO work_notes (work_note_id, work_id, tenant_id, author_user_id, input_kind, note_text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
			).bind(
				`${workId}-note`,
				workId,
				"tenant-1",
				"creator",
				"text",
				`Invented note for ${workId}`,
				"2027-01-01T00:00:00.000Z",
			),
		);
	}
	statements.push(
		...draftStatements({
			draftId: "existing-seed",
			workId: "work-existing-manual",
			criteria: "Existing seed criteria",
			steps: [
				{
					title: "Seed step",
					body: "Seed instruction",
					noteId: "work-existing-manual-note",
				},
			],
		}),
		...draftStatements({
			draftId: "existing-a",
			workId: "work-existing-manual",
			criteria: "Existing A criteria",
			steps: [
				{
					title: "A existing step",
					body: "A existing instruction",
					noteId: "work-existing-manual-note",
				},
			],
		}),
		...draftStatements({
			draftId: "existing-b",
			workId: "work-existing-manual",
			criteria: "Existing B criteria",
			steps: [
				{
					title: "B existing step",
					body: "B existing instruction",
					noteId: "work-existing-manual-note",
				},
			],
		}),
		...draftStatements({
			draftId: "race-a",
			workId: "work-race",
			criteria: "Race A criteria",
			steps: [
				{ title: "A step", body: "A instruction", noteId: "work-race-note" },
			],
		}),
		...draftStatements({
			draftId: "race-b",
			workId: "work-race",
			criteria: "Race B criteria",
			steps: [
				{ title: "B step", body: "B instruction", noteId: "work-race-note" },
			],
		}),
		...draftStatements({
			draftId: "put-failed",
			workId: "work-put-retry",
			criteria: "Put failed criteria",
			steps: [
				{
					title: "Put step",
					body: "Put instruction",
					noteId: "work-put-retry-note",
				},
			],
		}),
		...draftStatements({
			draftId: "put-other",
			workId: "work-put-retry",
			criteria: "Put other criteria",
			steps: [
				{
					title: "Other step",
					body: "Other instruction",
					noteId: "work-put-retry-note",
				},
			],
		}),
		...draftStatements({
			draftId: "batch-failed",
			workId: "work-batch-retry",
			criteria: "Batch failed criteria",
			steps: [
				{
					title: "Batch step",
					body: "Batch instruction",
					noteId: "work-batch-retry-note",
				},
			],
		}),
		...draftStatements({
			draftId: "batch-other",
			workId: "work-batch-retry",
			criteria: "Batch other criteria",
			steps: [
				{
					title: "Other step",
					body: "Other instruction",
					noteId: "work-batch-retry-note",
				},
			],
		}),
		...draftStatements({
			draftId: "idempotent",
			workId: "work-idempotent",
			criteria: "Idempotent criteria",
			steps: [
				{
					title: "Idempotent step",
					body: "Idempotent instruction",
					noteId: "work-idempotent-note",
				},
			],
		}),
		...draftStatements({
			draftId: "duplicate-note",
			workId: "work-duplicate-note",
			criteria: "Duplicate note criteria",
			steps: [
				{
					title: "First step",
					body: "First instruction",
					noteId: "work-duplicate-note-note",
				},
				{
					title: "Second step",
					body: "Second instruction",
					noteId: "work-duplicate-note-note",
				},
			],
		}),
	);
	await proxy.env.DB.batch(statements);
};

beforeAll(async () => {
	proxy = await createD1TestProxy<{ DB: D1Database }>();
	await seed();
}, 120000);

afterAll(async () => {
	await proxy.dispose();
});

const call = (
	path: string,
	options: { method?: string; database?: D1Database } = {},
) =>
	worker.fetch(
		new Request(`https://example.test${path}`, {
			method: options.method ?? "GET",
		}),
		{
			DB: (options.database ?? proxy.env.DB) as never,
			RECORDINGS: recordings,
			FEATURE_FLAGS: "manual,work-note,work-list,skill-map",
			viewerResolver: async () => viewer("creator"),
		},
	);

const publish = (draftId: string, database?: D1Database) =>
	call(`/api/manual-drafts/${draftId}/publish`, { method: "POST", database });

const readDocument = async (manualId: string) => {
	const response = await call(`/api/manuals/${manualId}`);
	expect(response.status).toBe(200);
	return (await response.json()) as {
		document: {
			manualVersionNumber: number;
			completionCriteria: string;
			steps: Array<{ instruction: string }>;
		};
	};
};

const removeHigherVersions = async (
	manualId: string,
	versionNumber: number,
) => {
	if (proxy.env.DB.batch === undefined)
		throw new Error("D1 batch is unavailable");
	await proxy.env.DB.batch([
		proxy.env.DB.prepare(
			"DELETE FROM manual_version_work_notes WHERE manual_id = ? AND manual_version_number > ?",
		).bind(manualId, versionNumber),
		proxy.env.DB.prepare(
			"DELETE FROM manual_versions WHERE manual_id = ? AND manual_version_number > ?",
		).bind(manualId, versionNumber),
	]);
};

describe("concurrent manual draft publishing through the worker", () => {
	it("publishes two drafts of a work without a manual as distinct versions with their own documents", async () => {
		recordings.enableFirstTwoPutGate();
		const responses = await Promise.all([publish("race-a"), publish("race-b")]);
		expect(responses.map((response) => response.status).sort()).toEqual([
			201, 201,
		]);
		const bodies = await Promise.all(
			responses.map(
				async (response) =>
					(await response.json()) as {
						manualId: string;
						manualVersionNumber: number;
					},
			),
		);
		const [first, second] = bodies;
		expect(first?.manualId).toBe(second?.manualId);
		expect(new Set(bodies.map((body) => body.manualVersionNumber))).toEqual(
			new Set([1, 2]),
		);
		const latest = await readDocument(first?.manualId ?? "");
		expect(["Race A criteria", "Race B criteria"]).toContain(
			latest.document.completionCriteria,
		);
		const earlierVersion = latest.document.manualVersionNumber === 2 ? 1 : 2;
		await removeHigherVersions(first?.manualId ?? "", earlierVersion);
		const earlier = await readDocument(first?.manualId ?? "");
		expect(["Race A criteria", "Race B criteria"]).toContain(
			earlier.document.completionCriteria,
		);
		expect(earlier.document.completionCriteria).not.toBe(
			latest.document.completionCriteria,
		);
	});

	it("publishes two drafts concurrently as distinct versions of an existing manual with their own documents", async () => {
		const seedResponse = await publish("existing-seed");
		expect(seedResponse.status).toBe(201);
		recordings.enableFirstTwoPutGate();
		const responses = await Promise.all([
			publish("existing-a"),
			publish("existing-b"),
		]);
		expect(responses.map((response) => response.status).sort()).toEqual([
			201, 201,
		]);
		const bodies = await Promise.all(
			responses.map(
				async (response) =>
					(await response.json()) as {
						manualId: string;
						manualVersionNumber: number;
					},
			),
		);
		const expectedCriteriaByResponse = [
			"Existing A criteria",
			"Existing B criteria",
		];
		const bodiesWithExpectedCriteria = bodies.map((body, index) => ({
			...body,
			expectedCriteria: expectedCriteriaByResponse[index],
		}));
		const manualIds = new Set(
			bodiesWithExpectedCriteria.map((body) => body.manualId),
		);
		expect(manualIds).toEqual(
			new Set([bodiesWithExpectedCriteria[0]?.manualId]),
		);
		expect(
			new Set(
				bodiesWithExpectedCriteria.map((body) => body.manualVersionNumber),
			),
		).toEqual(new Set([2, 3]));

		const versionsDescending = [...bodiesWithExpectedCriteria].sort(
			(first, second) => second.manualVersionNumber - first.manualVersionNumber,
		);
		for (const body of versionsDescending) {
			await removeHigherVersions(body.manualId, body.manualVersionNumber);
			const document = await readDocument(body.manualId);
			expect(document.document.completionCriteria).toBe(body.expectedCriteria);
		}
	});

	it("does not publish after document storage fails and later publishes each retry with its own version document", async () => {
		recordings.failNextPut();
		await expect(publish("put-failed")).rejects.toThrow(
			"forced document storage failure",
		);
		const unpublished = await proxy.env.DB.prepare(
			"SELECT published_at FROM manual_drafts WHERE manual_draft_id = ?",
		)
			.bind("put-failed")
			.first<{ published_at: string | null }>();
		expect(unpublished?.published_at).toBeNull();
		const other = await publish("put-other");
		expect(other.status).toBe(201);
		const retry = await publish("put-failed");
		expect(retry.status).toBe(201);
		const retryBody = (await retry.json()) as { manualId: string };
		const latest = await readDocument(retryBody.manualId);
		expect(latest.document.completionCriteria).toBe("Put failed criteria");
		await removeHigherVersions(retryBody.manualId, 1);
		const earlier = await readDocument(retryBody.manualId);
		expect(earlier.document.completionCriteria).toBe("Put other criteria");
	});

	it("does not publish after a D1 batch failure and permits a retry without exposing the failed document", async () => {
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
		await expect(publish("batch-failed", database)).rejects.toThrow(
			"manual draft publishing failed",
		);
		const other = await publish("batch-other");
		expect(other.status).toBe(201);
		const retry = await publish("batch-failed");
		expect(retry.status).toBe(201);
		const manualId = ((await retry.json()) as { manualId: string }).manualId;
		const latest = await readDocument(manualId);
		expect(latest.document.completionCriteria).toBe("Batch failed criteria");
		await removeHigherVersions(manualId, 1);
		const earlier = await readDocument(manualId);
		expect(earlier.document.completionCriteria).toBe("Batch other criteria");
	});

	it("creates exactly one version when one draft is published twice at the same moment", async () => {
		recordings.enableFirstTwoPutGate();
		const responses = await Promise.all([
			publish("idempotent"),
			publish("idempotent"),
		]);
		expect(responses.map((response) => response.status)).toEqual([201, 201]);
		const bodies = await Promise.all(
			responses.map((response) => response.json()),
		);
		expect(bodies[0]).toEqual(bodies[1]);
		const count = await proxy.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM manual_versions WHERE manual_id = ?",
		)
			.bind((bodies[0] as { manualId: string }).manualId)
			.first<{ count: number }>();
		expect(count?.count).toBe(1);
	});

	it("publishes a draft whose two steps cite the same work note", async () => {
		const response = await publish("duplicate-note");
		expect(response.status).toBe(201);
	});
});
