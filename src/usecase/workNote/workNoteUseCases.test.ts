import { describe, expect, it, vi } from "vitest";
import type { UserId } from "../../domain/shared/ids";
import type { UtcIso8601 } from "../../domain/shared/UtcIso8601";
import type { UserRegisteredWork } from "../../domain/work/UserRegisteredWork";
import {
	fixedNow,
	makeDependencies,
	makeStores,
	makeTranscriber,
	makeUser,
	note,
	otherTenantId,
	shareKnowledgeRole,
} from "./workNoteTestDoubles";
import {
	createWorkNoteForViewer,
	listWorkNotes,
	listWorkNoteWorks,
	transcribeWorkNoteAudioForViewer,
} from "./workNoteUseCases";

const registered = (
	workId: string,
	registeredBy: string,
	tenant = "tenant-1",
): UserRegisteredWork => ({
	workId,
	tenantId: tenant as UserRegisteredWork["tenantId"],
	workName: `work ${workId}`,
	workOrigin: "userRegistration",
	registeredByUserId: registeredBy as UserId,
});

const sharer = makeUser("sharer", {
	roleIds: ["role-share"],
	organizationIds: ["org-1"],
});
const sameOrgReader = makeUser("reader", {
	roleIds: [],
	organizationIds: ["org-1"],
});
const outsider = makeUser("outsider", {
	roleIds: [],
	organizationIds: ["org-2"],
});
const otherTenantSharer = makeUser("other", {
	tenant: otherTenantId,
	roleIds: ["role-share-other"],
	organizationIds: ["org-1"],
});

describe("listing work note works", () => {
	it("lists only works visible to the viewer and counts only visible notes", async () => {
		const stores = makeStores({
			users: [sharer, sameOrgReader, outsider],
			registeredWorks: [
				registered("work-a", "sharer"),
				registered("work-b", "outsider"),
			],
			workNotes: [
				note("n1", "work-a", sharer),
				note("n2", "work-a", sharer),
				note("n3", "work-b", outsider),
			],
		});
		const { dependencies } = makeDependencies(stores);

		const result = await listWorkNoteWorks(dependencies)(sameOrgReader);

		expect(result).toEqual({
			status: "ok",
			works: [
				{
					workId: "work-a",
					workName: "work work-a",
					workOrigin: "userRegistration",
					workNoteCount: 2,
					manualId: null,
					manualDraftId: null,
				},
			],
		});
	});

	it("does not list works or notes of another tenant", async () => {
		const stores = makeStores({
			users: [sharer, otherTenantSharer],
			registeredWorks: [registered("work-other", "other", otherTenantId)],
			workNotes: [note("n-other", "work-other", otherTenantSharer)],
		});
		const { dependencies } = makeDependencies(stores);

		const result = await listWorkNoteWorks(dependencies)(sharer);

		expect(result).toEqual({ status: "ok", works: [] });
	});

	it("forbids a stopped viewer", async () => {
		const stopped = makeUser("stopped", { accountStatus: "stopped" });
		const { dependencies } = makeDependencies(makeStores({ users: [stopped] }));

		expect(await listWorkNoteWorks(dependencies)(stopped)).toEqual({
			status: "forbidden",
		});
	});

	it("lists recording works only through recordings the viewer can see", async () => {
		const recorder = makeUser("recorder", { organizationIds: ["org-1"] });
		const stores = makeStores({
			users: [sameOrgReader, recorder],
			snapshot: {
				workAnalysis: {} as never,
				works: [
					{
						workId: "rec-work",
						workAnalysisId: "analysis",
						workName: "recorded",
						dailyOccurrenceCount: 1,
						dailyTimeSpentSeconds: 1,
					},
					{
						workId: "hidden-work",
						workAnalysisId: "analysis",
						workName: "hidden",
						dailyOccurrenceCount: 1,
						dailyTimeSpentSeconds: 1,
					},
				],
				occurrences: [
					{
						workId: "rec-work",
						recordingId: "rec-1",
						workerUserId: "recorder",
						startOffsetSeconds: 0,
						endOffsetSeconds: 1,
					},
					{
						workId: "hidden-work",
						recordingId: "rec-2",
						workerUserId: "outsider",
						startOffsetSeconds: 0,
						endOffsetSeconds: 1,
					},
				],
				workUserStatistics: [],
			},
			recordings: [
				{
					recordingId: "rec-1",
					recorderUserId: "recorder",
					recordingStatus: "saved",
					startedAt: fixedNow,
				} as never,
			],
		});
		const { dependencies } = makeDependencies(stores);
		const withUserEdit = {
			...dependencies,
			featureFlags: new Set(["user-edit"]),
		};

		const result = await listWorkNoteWorks(withUserEdit)(sameOrgReader);

		expect(
			result.status === "ok" && result.works.map((work) => work.workId),
		).toEqual(["rec-work"]);
	});
});

describe("listing work notes of one work", () => {
	it("hides notes of authors the viewer cannot see", async () => {
		const stores = makeStores({
			users: [sharer, sameOrgReader, outsider],
			registeredWorks: [registered("work-a", "sharer")],
			workNotes: [
				note("visible", "work-a", sharer),
				note("hidden", "work-a", outsider),
			],
		});
		const { dependencies } = makeDependencies(stores);

		const result = await listWorkNotes(dependencies)(sameOrgReader, "work-a");

		expect(
			result.status === "ok" && result.workNotes.map((item) => item.workNoteId),
		).toEqual(["visible"]);
	});

	it("reports workNotFound for a work the viewer cannot see, even when it exists in another tenant", async () => {
		const stores = makeStores({
			users: [sharer, otherTenantSharer],
			registeredWorks: [registered("work-other", "other", otherTenantId)],
			workNotes: [note("n", "work-other", otherTenantSharer)],
		});
		const { dependencies } = makeDependencies(stores);

		expect(await listWorkNotes(dependencies)(sharer, "work-other")).toEqual({
			status: "workNotFound",
		});
	});
});

describe("creating a work note", () => {
	it("registers a new work and saves the note when a work name is given", async () => {
		const stores = makeStores({ users: [sharer] });
		const { dependencies, userDirectory } = makeDependencies(stores, {
			ids: ["new-work", "new-note"],
		});

		const result = await createWorkNoteForViewer(dependencies)(sharer, {
			target: { newWorkName: "  packing  " },
			inputKind: "text",
			noteText: "fold the box first",
		});

		expect(userDirectory.listRolesByTenantId).toHaveBeenCalled();
		expect(result).toEqual({
			status: "created",
			workNote: {
				workNoteId: "new-note",
				workId: "new-work",
				workName: "packing",
				authorUserId: "sharer",
				authorDisplayName: "name-sharer",
				inputKind: "text",
				noteText: "fold the box first",
				createdAt: fixedNow,
				tenantId: "tenant-1",
			},
		});
		expect(stores.savedRegisteredWorks).toEqual([
			{
				work: {
					workId: "new-work",
					tenantId: "tenant-1",
					workName: "packing",
					workOrigin: "userRegistration",
					registeredByUserId: "sharer",
				},
				registeredAt: fixedNow,
			},
		]);
		expect(stores.workNotes).toHaveLength(1);
	});

	it("saves nothing when the note is empty", async () => {
		const stores = makeStores({ users: [sharer] });
		const { dependencies } = makeDependencies(stores, {
			ids: ["new-work", "new-note"],
		});

		const result = await createWorkNoteForViewer(dependencies)(sharer, {
			target: { newWorkName: "packing" },
			inputKind: "text",
			noteText: "   ",
		});

		expect(result).toEqual({ status: "invalid", reason: "emptyNoteText" });
		expect(stores.savedRegisteredWorks).toEqual([]);
		expect(stores.workNotes).toEqual([]);
	});

	it("rejects an empty work name without saving", async () => {
		const stores = makeStores({ users: [sharer] });
		const { dependencies } = makeDependencies(stores, {
			ids: ["new-work", "new-note"],
		});

		const result = await createWorkNoteForViewer(dependencies)(sharer, {
			target: { newWorkName: " " },
			inputKind: "text",
			noteText: "text",
		});

		expect(result).toEqual({ status: "invalid", reason: "emptyWorkName" });
		expect(stores.savedRegisteredWorks).toEqual([]);
	});

	it("forbids a viewer without shareKnowledge", async () => {
		const stores = makeStores({ users: [sameOrgReader] });
		const { dependencies } = makeDependencies(stores, { ids: ["w", "n"] });

		const result = await createWorkNoteForViewer(dependencies)(sameOrgReader, {
			target: { newWorkName: "packing" },
			inputKind: "text",
			noteText: "text",
		});

		expect(result).toEqual({ status: "forbidden" });
		expect(stores.workNotes).toEqual([]);
	});

	it("does not attach a note to another tenant's work", async () => {
		const stores = makeStores({
			users: [sharer, otherTenantSharer],
			registeredWorks: [registered("work-other", "other", otherTenantId)],
		});
		const { dependencies } = makeDependencies(stores, { ids: ["n"] });

		const result = await createWorkNoteForViewer(dependencies)(sharer, {
			target: { workId: "work-other" },
			inputKind: "text",
			noteText: "text",
		});

		expect(result).toEqual({ status: "workNotFound" });
		expect(stores.workNotes).toEqual([]);
	});

	it("does not attach a note to a work the viewer cannot see in the same tenant", async () => {
		const stores = makeStores({
			users: [sharer, outsider],
			registeredWorks: [registered("work-out", "outsider")],
		});
		const { dependencies } = makeDependencies(stores, { ids: ["n"] });

		expect(
			await createWorkNoteForViewer(dependencies)(sharer, {
				target: { workId: "work-out" },
				inputKind: "text",
				noteText: "text",
			}),
		).toEqual({ status: "workNotFound" });
	});

	it("saves a voice note on an existing visible work", async () => {
		const stores = makeStores({
			users: [sharer],
			registeredWorks: [registered("work-a", "sharer")],
		});
		const { dependencies } = makeDependencies(stores, { ids: ["n"] });

		const result = await createWorkNoteForViewer(dependencies)(sharer, {
			target: { workId: "work-a" },
			inputKind: "voice",
			noteText: "spoken text",
		});

		expect(result.status).toBe("created");
		expect(stores.savedRegisteredWorks).toEqual([]);
		expect(stores.workNotes[0]?.inputKind).toBe("voice");
	});
});

describe("transcribing a work note", () => {
	const audio = {
		status: "ok" as const,
		audioBytes: new Uint8Array([1, 2, 3]),
		audioMimeType: "audio/webm",
	};

	it("counts the operation and returns the transcript", async () => {
		const stores = makeStores({ users: [sharer] });
		const { dependencies, userDirectory } = makeDependencies(stores);
		const transcriber = makeTranscriber("hello");
		const consumeDailyOperation = vi.fn(async () => ({
			status: "counted" as const,
			usageCount: {} as never,
		}));

		const result = await transcribeWorkNoteAudioForViewer({
			userDirectory: dependencies.userDirectory as never,
			transcriber,
			consumeDailyOperation: consumeDailyOperation as never,
			now: () => fixedNow,
		})(sharer, async () => audio);

		expect(userDirectory).toBeDefined();
		expect(consumeDailyOperation).toHaveBeenCalledWith({
			userId: "sharer",
			operation: "transcribeWorkNote",
			occurredAt: fixedNow,
		});
		expect(transcriber.transcribeWorkNoteAudio).toHaveBeenCalledWith({
			audioBytes: audio.audioBytes,
			audioMimeType: "audio/webm",
		});
		expect(result).toEqual({ status: "transcribed", transcriptText: "hello" });
	});

	it("returns limitReached with the next usage time and does not call the AI", async () => {
		const stores = makeStores({ users: [sharer] });
		const { dependencies } = makeDependencies(stores);
		const transcriber = makeTranscriber();

		const result = await transcribeWorkNoteAudioForViewer({
			userDirectory: dependencies.userDirectory as never,
			transcriber,
			consumeDailyOperation: vi.fn(async () => ({
				status: "limitReached" as const,
				usageCount: {} as never,
			})) as never,
			now: () => fixedNow,
		})(sharer, async () => audio);

		expect(result).toEqual({
			status: "limitReached",
			availableAt: "2026-12-31T15:00:00.000Z" as UtcIso8601,
		});
		expect(transcriber.transcribeWorkNoteAudio).not.toHaveBeenCalled();
	});

	it("stops before counting when the audio cannot be read", async () => {
		const stores = makeStores({ users: [sharer] });
		const { dependencies } = makeDependencies(stores);
		const consumeDailyOperation = vi.fn();

		const result = await transcribeWorkNoteAudioForViewer({
			userDirectory: dependencies.userDirectory as never,
			transcriber: makeTranscriber(),
			consumeDailyOperation: consumeDailyOperation as never,
			now: () => fixedNow,
		})(sharer, async () => ({ status: "tooLarge" }));

		expect(result).toEqual({ status: "tooLarge" });
		expect(consumeDailyOperation).not.toHaveBeenCalled();
	});

	it("forbids a viewer without shareKnowledge before reading audio", async () => {
		const stores = makeStores({
			users: [sameOrgReader],
			roles: [shareKnowledgeRole],
		});
		const { dependencies } = makeDependencies(stores);
		const readAudio = vi.fn();

		const result = await transcribeWorkNoteAudioForViewer({
			userDirectory: dependencies.userDirectory as never,
			transcriber: makeTranscriber(),
			consumeDailyOperation: vi.fn() as never,
			now: () => fixedNow,
		})(sameOrgReader, readAudio);

		expect(result).toEqual({ status: "forbidden" });
		expect(readAudio).not.toHaveBeenCalled();
	});
});
