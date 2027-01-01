import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PlatformProxy } from "wrangler";
import type { D1Database, D1Statement } from "../adapter/d1/D1Database";
import { D1R2ManualDocumentStore } from "../adapter/d1/D1R2ManualDocumentStore";
import { createD1TestProxy } from "../adapter/d1/testing/D1TestDatabase";
import { createR2ManualDocumentStore } from "../adapter/r2/R2ManualDocumentStore";
import type { ManualId } from "../domain/shared/ids";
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

	releasePutGate(): void {
		this.putGate?.resolve();
		this.putGate = null;
	}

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

let existingSeedStatus = 0;

beforeAll(async () => {
	proxy = await createD1TestProxy<{ DB: D1Database }>();
	await seed();
	existingSeedStatus = (await publish(new FakeBucket(), "existing-seed"))
		.status;
}, 120000);

afterAll(async () => {
	await proxy.dispose();
});

const call = (
	path: string,
	options: { recordings: FakeBucket; method?: string; database?: D1Database },
) =>
	worker.fetch(
		new Request(`https://example.test${path}`, {
			method: options.method ?? "GET",
		}),
		{
			DB: (options.database ?? proxy.env.DB) as never,
			RECORDINGS: options.recordings,
			FEATURE_FLAGS: "manual,work-note,work-list,skill-map",
			viewerResolver: async () => viewer("creator"),
		},
	);

const publish = (
	recordings: FakeBucket,
	draftId: string,
	database?: D1Database,
) =>
	call(`/api/manual-drafts/${draftId}/publish`, {
		recordings,
		method: "POST",
		database,
	});

const publishTogether = (
	recordings: FakeBucket,
	firstDraftId: string,
	secondDraftId: string,
) => {
	recordings.enableFirstTwoPutGate();
	const publishReleasingGate = async (draftId: string) => {
		try {
			return await publish(recordings, draftId);
		} finally {
			recordings.releasePutGate();
		}
	};
	return Promise.all([
		publishReleasingGate(firstDraftId),
		publishReleasingGate(secondDraftId),
	]);
};

const readDocument = async (
	recordings: FakeBucket,
	manualId: string,
	manualVersionNumber: number,
) => {
	const document = await new D1R2ManualDocumentStore(
		proxy.env.DB,
		recordings,
		createR2ManualDocumentStore(recordings),
	).findManualDocument({
		manualId: manualId as ManualId,
		manualVersionNumber,
	});
	if (document === null) throw new Error("manual document is missing");
	return document;
};

describe("concurrent manual draft publishing through the worker", () => {
	const raceRecordings = new FakeBucket();
	let raceResponses: Response[] = [];
	beforeAll(async () => {
		raceResponses = await publishTogether(raceRecordings, "race-a", "race-b");
	});

	it("publishes two drafts of a work without a manual as distinct versions with their own documents", async () => {
		const recordings = raceRecordings;
		const responses = raceResponses;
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
		const criteriaByVersion = await Promise.all(
			[1, 2].map(
				async (versionNumber) =>
					(await readDocument(recordings, first?.manualId ?? "", versionNumber))
						.completionCriteria,
			),
		);
		expect(criteriaByVersion.sort()).toEqual([
			"Race A criteria",
			"Race B criteria",
		]);
	});

	it("publishes two drafts concurrently as distinct versions of an existing manual with their own documents", async () => {
		const recordings = new FakeBucket();
		expect(existingSeedStatus).toBe(201);
		const responses = await publishTogether(
			recordings,
			"existing-a",
			"existing-b",
		);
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

		for (const body of bodiesWithExpectedCriteria) {
			const document = await readDocument(
				recordings,
				body.manualId,
				body.manualVersionNumber,
			);
			expect(document.completionCriteria).toBe(body.expectedCriteria);
		}
	});

	const putRecordings = new FakeBucket();

	it("does not publish after document storage fails", async () => {
		const recordings = putRecordings;
		recordings.failNextPut();
		await expect(publish(recordings, "put-failed")).rejects.toThrow(
			"forced document storage failure",
		);
		const unpublished = await proxy.env.DB.prepare(
			"SELECT published_at FROM manual_drafts WHERE manual_draft_id = ?",
		)
			.bind("put-failed")
			.first<{ published_at: string | null }>();
		expect(unpublished?.published_at).toBeNull();
	});

	it("publishes each retry after a document storage failure with its own version document", async () => {
		const recordings = putRecordings;
		const other = await publish(recordings, "put-other");
		expect(other.status).toBe(201);
		const retry = await publish(recordings, "put-failed");
		expect(retry.status).toBe(201);
		const retryBody = (await retry.json()) as { manualId: string };
		const latest = await readDocument(recordings, retryBody.manualId, 2);
		expect(latest.completionCriteria).toBe("Put failed criteria");
		const earlier = await readDocument(recordings, retryBody.manualId, 1);
		expect(earlier.completionCriteria).toBe("Put other criteria");
	});

	const batchRecordings = new FakeBucket();

	it("does not publish after a D1 batch failure", async () => {
		const recordings = batchRecordings;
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
		await expect(publish(recordings, "batch-failed", database)).rejects.toThrow(
			"manual draft publishing failed",
		);
	});

	it("permits a retry after a D1 batch failure without exposing the failed document", async () => {
		const recordings = batchRecordings;
		const other = await publish(recordings, "batch-other");
		expect(other.status).toBe(201);
		const retry = await publish(recordings, "batch-failed");
		expect(retry.status).toBe(201);
		const manualId = ((await retry.json()) as { manualId: string }).manualId;
		const latest = await readDocument(recordings, manualId, 2);
		expect(latest.completionCriteria).toBe("Batch failed criteria");
		const earlier = await readDocument(recordings, manualId, 1);
		expect(earlier.completionCriteria).toBe("Batch other criteria");
	});

	it("creates exactly one version when one draft is published twice at the same moment", async () => {
		const recordings = new FakeBucket();
		const responses = await publishTogether(
			recordings,
			"idempotent",
			"idempotent",
		);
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
		const recordings = new FakeBucket();
		const response = await publish(recordings, "duplicate-note");
		expect(response.status).toBe(201);
	});
});
