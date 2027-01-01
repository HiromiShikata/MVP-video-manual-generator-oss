import { describe, expect, it } from "vitest";
import type { ManualDraft } from "../../domain/manual/ManualDraft";
import type { ManualDraftRepository } from "../../domain/manual/ManualDraftRepository";
import type {
	ManualDraftId,
	ManualId,
	TenantId,
	WorkNoteId,
} from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import {
	makeUser,
	otherTenantId,
	tenantId,
} from "../workNote/workNoteTestDoubles";
import type { WorkNoteWithNames } from "../workNote/workNoteUseCases";
import type {
	ManualDraftWriter,
	ManualDraftWriterOutput,
} from "./manualDraftPorts";
import {
	createManualDraftForViewer,
	getManualDraftForViewer,
	type ListVisibleWorkNotes,
	type ManualDraftUseCaseDependencies,
	publishManualDraftForViewer,
	updateManualDraftForViewer,
} from "./manualDraftUseCases";

const now = "2026-12-31T01:00:00.000Z" as UtcIso8601;
const author = makeUser("author");
const coworker = makeUser("coworker");

const note = (workNoteId: string, noteText: string): WorkNoteWithNames => ({
	workNoteId: workNoteId as WorkNoteId,
	workId: "work-1",
	tenantId,
	authorUserId: author.userId,
	inputKind: "text",
	noteText,
	createdAt: now,
	workName: "Sample work",
	authorDisplayName: author.displayName,
});

const notes = [
	note("note-1", "Open the sheet and enter 12 rows."),
	note("note-2", "Save it."),
];

class InMemoryDraftRepository implements ManualDraftRepository {
	drafts = new Map<string, ManualDraft>();
	async listPublishedNoteBasedManualSteps() {
		return [];
	}
	async listManualDraftsByWork({
		tenantId: t,
		workId,
	}: {
		tenantId: TenantId;
		workId: string;
	}) {
		return [...this.drafts.values()].filter(
			(d) => d.tenantId === t && d.workId === workId,
		);
	}
	async findManualDraftById({
		tenantId: t,
		manualDraftId,
	}: {
		tenantId: TenantId;
		manualDraftId: ManualDraftId;
	}) {
		const draft = this.drafts.get(manualDraftId);
		return draft !== undefined && draft.tenantId === t ? draft : null;
	}
	async saveManualDraft({ manualDraft }: { manualDraft: ManualDraft }) {
		this.drafts.set(manualDraft.manualDraftId, manualDraft);
	}
	published: { manualId: ManualId; manualVersionNumber: number }[] = [];
	async publishManualDraft({
		document,
	}: {
		document: { manualId: ManualId; manualVersionNumber: number };
	}) {
		const result = {
			manualId: document.manualId,
			manualVersionNumber: document.manualVersionNumber,
		};
		this.published.push(result);
		return result;
	}
}

const aiOutput = (
	overrides: Partial<ManualDraftWriterOutput> = {},
): ManualDraftWriterOutput => ({
	prerequisites: [],
	steps: [
		{
			stepTitle: "Open the sheet",
			stepBody: "Open the sheet.",
			citedWorkNoteIds: ["note-1" as WorkNoteId],
		},
		{
			stepTitle: "Save it",
			stepBody: "Save it.",
			citedWorkNoteIds: ["note-2" as WorkNoteId],
		},
	],
	completionCriteria: ["The sheet is saved."],
	...overrides,
});

const setup = (
	options: {
		visible?: Awaited<ReturnType<ListVisibleWorkNotes>>;
		writerOutput?: ManualDraftWriterOutput;
		limitReached?: boolean;
		existingVersionNumbers?: number[];
	} = {},
) => {
	const repository = new InMemoryDraftRepository();
	const writerCalls: number[] = [];
	const countCalls: number[] = [];
	const writer: ManualDraftWriter = {
		async writeManualDraft() {
			writerCalls.push(1);
			return options.writerOutput ?? aiOutput();
		},
	};
	const deps: ManualDraftUseCaseDependencies = {
		manualDraftRepository: repository,
		manualDraftWriter: writer,
		manualRepository: {
			findManualByWorkId: async () =>
				options.existingVersionNumbers === undefined
					? null
					: {
							manualId: "recorded-manual",
							workId: "work-1",
							voiceReuseAllowed: false,
						},
			listManualVersionsByManualId: async () =>
				(options.existingVersionNumbers ?? []).map((manualVersionNumber) => ({
					manualId: "recorded-manual" as ManualId,
					manualVersionNumber,
					createdAt: now,
					artifactKinds: ["document" as const],
				})),
		},
		listVisibleWorkNotes: async () =>
			options.visible ?? {
				status: "ok",
				workName: "Sample work",
				workNotes: notes,
			},
		consumeDailyOperation: async () => {
			countCalls.push(1);
			return options.limitReached
				? {
						status: "limitReached",
						usageCount: {
							userId: author.userId,
							usageDayJst: "2026-12-31",
							countedOperationCount: 10,
							dailyLimit: 10,
						},
					}
				: {
						status: "counted",
						usageCount: {
							userId: author.userId,
							usageDayJst: "2026-12-31",
							countedOperationCount: 1,
							dailyLimit: 10,
						},
					};
		},
		newId: () => "draft-1",
		now: () => now,
	};
	return { deps, repository, writerCalls, countCalls };
};

describe("createManualDraftForViewer", () => {
	it("returns the visibility result of the work notes without calling AI or counting", async () => {
		for (const status of ["forbidden", "workNotFound"] as const) {
			const { deps, writerCalls, countCalls } = setup({ visible: { status } });
			expect(await createManualDraftForViewer(deps)(author, "work-1")).toEqual({
				status,
			});
			expect(writerCalls).toEqual([]);
			expect(countCalls).toEqual([]);
		}
	});

	it("rejects a work without any note before counting or calling AI", async () => {
		const { deps, writerCalls, countCalls } = setup({
			visible: { status: "ok", workName: "Sample work", workNotes: [] },
		});
		expect(await createManualDraftForViewer(deps)(author, "work-1")).toEqual({
			status: "noWorkNotes",
		});
		expect(writerCalls).toEqual([]);
		expect(countCalls).toEqual([]);
	});

	it("returns limitReached with the next usable time and does not call AI", async () => {
		const { deps, writerCalls } = setup({ limitReached: true });
		expect(await createManualDraftForViewer(deps)(author, "work-1")).toEqual({
			status: "limitReached",
			availableAt: "2026-12-31T15:00:00.000Z",
		});
		expect(writerCalls).toEqual([]);
	});

	it.each([
		{
			name: "a number that no work note states",
			writerOutput: aiOutput({ completionCriteria: ["Wait 7 minutes."] }),
			expected: { status: "rejected", reason: "numberNotInWorkNotes" },
		},
		{
			name: "a step citing a note that was not given",
			writerOutput: aiOutput({
				steps: [
					{
						stepTitle: "Open",
						stepBody: "Open.",
						citedWorkNoteIds: ["note-other" as WorkNoteId],
					},
				],
			}),
			expected: { status: "rejected", reason: "citedWorkNoteNotInWork" },
		},
		{
			name: "a step without any citation",
			writerOutput: aiOutput({
				steps: [{ stepTitle: "Open", stepBody: "Open.", citedWorkNoteIds: [] }],
			}),
			expected: { status: "rejected", reason: "stepWithoutCitation" },
		},
	])(
		"saves nothing when the AI output has $name",
		async ({ writerOutput, expected }) => {
			const { deps, repository } = setup({ writerOutput });
			expect(await createManualDraftForViewer(deps)(author, "work-1")).toEqual(
				expected,
			);
			expect(repository.drafts.size).toBe(0);
		},
	);

	it("saves a draft with zero prerequisites and counts the operation once", async () => {
		const { deps, repository, countCalls } = setup();
		const result = await createManualDraftForViewer(deps)(author, "work-1");
		expect(result.status).toBe("created");
		expect(countCalls).toEqual([1]);
		const saved = repository.drafts.get("draft-1" as ManualDraftId);
		expect(saved?.prerequisites).toEqual([]);
		expect(saved?.createdByUserId).toBe(author.userId);
		expect(saved?.publishedAt).toBeNull();
	});
});

describe("getManualDraftForViewer", () => {
	it.each([
		{ name: "the creator", viewer: () => author, expected: "ok" },
		{
			name: "another user of the same tenant",
			viewer: () => coworker,
			expected: "notFound",
		},
		{
			name: "a user of another tenant",
			viewer: () => makeUser("other", { tenant: otherTenantId }),
			expected: "notFound",
		},
	])("returns $expected to $name", async ({ viewer, expected }) => {
		const { deps, repository } = setup();
		await createManualDraftForViewer(deps)(author, "work-1");
		const result = await getManualDraftForViewer({
			...deps,
			manualDraftRepository: repository,
		})(viewer(), "draft-1");
		expect(result.status).toBe(expected);
	});
});

describe("updateManualDraftForViewer", () => {
	const edit = {
		prerequisites: ["Sheet is open."],
		steps: [
			{
				stepTitle: "Save",
				stepBody: "Save it.",
				workNoteIds: ["note-2" as WorkNoteId],
			},
		],
		completionCriteria: ["Saved."],
	};

	it("replaces the steps for the creator", async () => {
		const { deps, repository } = setup();
		await createManualDraftForViewer(deps)(author, "work-1");
		const result = await updateManualDraftForViewer(deps)(
			author,
			"draft-1",
			edit,
		);
		expect(result.status).toBe("ok");
		expect(
			repository.drafts
				.get("draft-1" as ManualDraftId)
				?.steps.map((s) => s.stepTitle),
		).toEqual(["Save"]);
	});

	it("returns notFound to another user and rejects a step without a citation", async () => {
		const { deps } = setup();
		await createManualDraftForViewer(deps)(author, "work-1");
		expect(
			await updateManualDraftForViewer(deps)(coworker, "draft-1", edit),
		).toEqual({ status: "notFound" });
		expect(
			await updateManualDraftForViewer(deps)(author, "draft-1", {
				...edit,
				steps: [{ stepTitle: "Save", stepBody: "Save it.", workNoteIds: [] }],
			}),
		).toEqual({ status: "rejected", reason: "stepWithoutCitation" });
	});

	it("refuses an edit of a published draft", async () => {
		const { deps, repository } = setup();
		await createManualDraftForViewer(deps)(author, "work-1");
		const draft = repository.drafts.get("draft-1" as ManualDraftId);
		if (draft === undefined) throw new Error("draft was not saved");
		repository.drafts.set("draft-1", { ...draft, publishedAt: now });
		expect(
			await updateManualDraftForViewer(deps)(author, "draft-1", edit),
		).toEqual({ status: "alreadyPublished" });
	});
});

describe("publishManualDraftForViewer", () => {
	it.each([
		{
			name: "creates a new manual id for a work without a manual",
			existingVersionNumbers: undefined,
			expected: { manualId: "draft-1", manualVersionNumber: 1 },
		},
		{
			name: "adds the next version to the manual the work already has",
			existingVersionNumbers: [1, 2],
			expected: { manualId: "recorded-manual", manualVersionNumber: 3 },
		},
	])("$name", async ({ existingVersionNumbers, expected }) => {
		const { deps, repository } = setup({ existingVersionNumbers });
		await createManualDraftForViewer(deps)(author, "work-1");
		expect(await publishManualDraftForViewer(deps)(author, "draft-1")).toEqual({
			status: "published",
			...expected,
		});
		expect(repository.published).toEqual([expected]);
	});

	it("returns the stored manual identity of a published draft", async () => {
		const { deps, repository } = setup();
		await createManualDraftForViewer(deps)(author, "work-1");
		const draft = repository.drafts.get("draft-1");
		if (draft === undefined) throw new Error("draft was not saved");
		repository.drafts.set("draft-1", {
			...draft,
			publishedAt: now,
			publishedManualId: "stored-manual",
			publishedManualVersionNumber: 4,
		});
		expect(await publishManualDraftForViewer(deps)(author, "draft-1")).toEqual({
			status: "published",
			manualId: "stored-manual",
			manualVersionNumber: 4,
		});
		expect(repository.published).toEqual([]);
	});

	it.each([
		{
			name: "another user of the same tenant",
			viewer: () => coworker,
		},
		{
			name: "the creator with a stopped account",
			viewer: () => makeUser("author", { accountStatus: "stopped" }),
		},
	])(
		"returns notFound to $name for an already published draft",
		async ({ viewer }) => {
			const { deps, repository } = setup();
			await createManualDraftForViewer(deps)(author, "work-1");
			const draft = repository.drafts.get("draft-1");
			if (draft === undefined) throw new Error("draft was not saved");
			repository.drafts.set("draft-1", {
				...draft,
				publishedAt: now,
				publishedManualId: "stored-manual",
				publishedManualVersionNumber: 4,
			});

			expect(
				await publishManualDraftForViewer(deps)(viewer(), "draft-1"),
			).toEqual({
				status: "notFound",
			});
			expect(repository.published).toEqual([]);
		},
	);

	it("fails instead of inventing an identity for a published draft without one", async () => {
		const { deps, repository } = setup();
		await createManualDraftForViewer(deps)(author, "work-1");
		const draft = repository.drafts.get("draft-1");
		if (draft === undefined) throw new Error("draft was not saved");
		repository.drafts.set("draft-1", { ...draft, publishedAt: now });
		await expect(
			publishManualDraftForViewer(deps)(author, "draft-1"),
		).rejects.toThrow("has no stored manual identity");
	});
});
