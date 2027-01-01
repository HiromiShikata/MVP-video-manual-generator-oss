import { describe, expect, it } from "vitest";
import type { ManualDraft } from "../../../domain/manual/ManualDraft";
import type { ManualDraftRepository } from "../../../domain/manual/ManualDraftRepository";
import type {
	ManualDraftId,
	ManualId,
	TenantId,
	WorkNoteId,
} from "../../../domain/shared/ids";
import type { UtcIso8601 } from "../../../domain/shared/UtcIso8601";
import type { User } from "../../../domain/user/User";
import type { ManualDraftWriter } from "../../../usecase/manual/manualDraftPorts";
import {
	makeUser,
	tenantId,
} from "../../../usecase/workNote/workNoteTestDoubles";
import {
	handleManualDraftRequest,
	isManualDraftPath,
} from "./manualDraftEndpoint";

const now = "2026-12-31T01:00:00.000Z" as UtcIso8601;
const author = makeUser("author");
const stranger = makeUser("stranger");

class Repo implements ManualDraftRepository {
	drafts = new Map<string, ManualDraft>();
	async listPublishedNoteBasedManualSteps() {
		return [];
	}
	async listManualDraftsByWork() {
		return [];
	}
	async findManualDraftById({
		tenantId: t,
		manualDraftId,
	}: {
		tenantId: TenantId;
		manualDraftId: ManualDraftId;
	}) {
		const d = this.drafts.get(manualDraftId);
		return d !== undefined && d.tenantId === t ? d : null;
	}
	async saveManualDraft({ manualDraft }: { manualDraft: ManualDraft }) {
		this.drafts.set(manualDraft.manualDraftId, manualDraft);
	}
	async publishManualDraft({
		draft,
		publishedAt,
	}: {
		draft: ManualDraft;
		document: unknown;
		publishedAt: string;
	}) {
		this.drafts.set(draft.manualDraftId, {
			...draft,
			publishedAt: publishedAt as UtcIso8601,
			publishedManualId: "manual-1",
			publishedManualVersionNumber: 1,
		});
		return { manualId: "manual-1" as ManualId, manualVersionNumber: 1 };
	}
}

const writerOutput = {
	prerequisites: [],
	steps: [
		{
			stepTitle: "Open",
			stepBody: "Open the sheet.",
			citedWorkNoteIds: ["note-1" as WorkNoteId],
		},
	],
	completionCriteria: ["Saved."],
};

const build = (
	options: {
		writer?: ManualDraftWriter;
		limitReached?: boolean;
		viewer?: User | null;
		repository?: Repo;
	} = {},
) => {
	const repository = options.repository ?? new Repo();
	const deps = {
		viewerResolver: async () =>
			options.viewer === undefined ? author : options.viewer,
		manualDraft: {
			manualDraftRepository: repository,
			manualRepository: {
				findManualByWorkId: async () => null,
				listManualVersionsByManualId: async () => [],
			},
			manualDraftWriter: options.writer ?? {
				writeManualDraft: async () => writerOutput,
			},
			listVisibleWorkNotes: async (viewer: User) =>
				viewer.userId === author.userId
					? {
							status: "ok" as const,
							workName: "Sample work",
							workNotes: [
								{
									workNoteId: "note-1" as WorkNoteId,
									workId: "work-1",
									tenantId,
									authorUserId: author.userId,
									inputKind: "text" as const,
									noteText: "Open the sheet.",
									createdAt: now,
									workName: "Sample work",
									authorDisplayName: author.displayName,
								},
							],
						}
					: { status: "workNotFound" as const },
			consumeDailyOperation: async () =>
				options.limitReached
					? {
							status: "limitReached" as const,
							usageCount: {
								userId: author.userId,
								usageDayJst: "2026-12-31",
								countedOperationCount: 10,
								dailyLimit: 10,
							},
						}
					: {
							status: "counted" as const,
							usageCount: {
								userId: author.userId,
								usageDayJst: "2026-12-31",
								countedOperationCount: 1,
								dailyLimit: 10,
							},
						},
			newId: () => "draft-1",
			now: () => now,
		},
	};
	const call = (method: string, path: string, body?: unknown) =>
		handleManualDraftRequest(
			new Request(`https://example.test${path}`, {
				method,
				headers: { "content-type": "application/json" },
				body: body === undefined ? undefined : JSON.stringify(body),
			}),
			deps,
		);
	return { call, repository };
};

describe("manual draft routes", () => {
	it.each([
		["/api/works/work-1/manual-drafts", true],
		["/api/manual-drafts/draft-1", true],
		["/api/work-notes", false],
		["/api/manual-drafts", false],
	])("recognizes %s as a manual draft path: %s", (path, expected) => {
		expect(isManualDraftPath(path)).toBe(expected);
	});

	it("answers 401 without a viewer", async () => {
		const { call } = build({ viewer: null });
		expect(
			(await call("POST", "/api/works/work-1/manual-drafts"))?.status,
		).toBe(401);
	});

	it("creates a draft with 201 and cites the note in each step", async () => {
		const { call } = build();
		const response = await call("POST", "/api/works/work-1/manual-drafts");
		expect(response?.status).toBe(201);
		const body = (await response?.json()) as {
			manualDraft: { steps: { workNotes: { workNoteId: string }[] }[] };
		};
		expect(
			body.manualDraft.steps[0]?.workNotes.map((note) => note.workNoteId),
		).toEqual(["note-1"]);
	});

	it("answers 429 with availableAt when the daily limit is reached", async () => {
		const { call } = build({ limitReached: true });
		const response = await call("POST", "/api/works/work-1/manual-drafts");
		expect(response?.status).toBe(429);
		expect(await response?.json()).toEqual({
			error: "dailyLimitReached",
			availableAt: "2026-12-31T15:00:00.000Z",
		});
	});

	it("answers 422 and saves nothing when the AI draft cites a number no note states", async () => {
		const writer: ManualDraftWriter = {
			writeManualDraft: async () => ({
				...writerOutput,
				completionCriteria: ["Wait 9 minutes."],
			}),
		};
		const { call, repository } = build({ writer });
		const response = await call("POST", "/api/works/work-1/manual-drafts");
		expect(response?.status).toBe(422);
		expect(await response?.json()).toEqual({
			error: "aiDraftRejected",
			reason: "numberNotInWorkNotes",
		});
		expect(repository.drafts.size).toBe(0);
	});

	it("answers 404 for a stranger reading the draft and 400 for an invalid edit", async () => {
		const owner = build();
		const { call } = owner;
		await call("POST", "/api/works/work-1/manual-drafts");
		expect((await call("GET", "/api/manual-drafts/draft-1"))?.status).toBe(200);
		const strangerCall = build({
			viewer: stranger,
			repository: owner.repository,
		});
		expect(
			(await strangerCall.call("GET", "/api/manual-drafts/draft-1"))?.status,
		).toBe(404);
		expect(
			(
				await call("PUT", "/api/manual-drafts/draft-1", {
					prerequisites: "none",
				})
			)?.status,
		).toBe(400);
	});

	it("rejects a method that the route does not accept", async () => {
		const { call } = build();
		expect((await call("DELETE", "/api/manual-drafts/draft-1"))?.status).toBe(
			405,
		);
	});

	it("publishes a draft and returns its manual identity", async () => {
		const { call } = build();
		await call("POST", "/api/works/work-1/manual-drafts");
		const response = await call("POST", "/api/manual-drafts/draft-1/publish");

		expect(response?.status).toBe(201);
		expect(await response?.json()).toEqual({
			manualId: "manual-1",
			manualVersionNumber: 1,
		});
	});
});
