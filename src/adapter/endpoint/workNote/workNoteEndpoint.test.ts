import { describe, expect, it, vi } from "vitest";
import type { UtcIso8601 } from "../../../domain/shared/UtcIso8601";
import {
	fixedNow,
	makeDependencies,
	makeStores,
	makeTranscriber,
	makeUser,
	note,
} from "../../../usecase/workNote/workNoteTestDoubles";
import {
	handleWorkNoteRequest,
	workNoteAudioMaximumBytes,
} from "./workNoteEndpoint";

const sharer = makeUser("sharer", {
	roleIds: ["role-share"],
	organizationIds: ["org-1"],
});
const reader = makeUser("reader", { organizationIds: ["org-1"] });

const endpoint = (
	options: {
		viewer?: ReturnType<typeof makeUser> | null;
		transcriptionCount?: "counted" | "limitReached";
		stores?: Parameters<typeof makeStores>[0];
	} = {},
) => {
	const stores = makeStores({
		users: [sharer, reader],
		...(options.stores ?? {}),
	});
	const { dependencies } = makeDependencies(stores, {
		ids: ["w1", "n1", "w2", "n2"],
	});
	const transcriber = makeTranscriber("spoken words");
	const consume = vi.fn(async () =>
		options.transcriptionCount === "limitReached"
			? { status: "limitReached" as const, usageCount: {} as never }
			: { status: "counted" as const, usageCount: {} as never },
	);
	return {
		stores,
		transcriber,
		consume,
		dependencies: {
			viewerResolver: async () =>
				options.viewer === undefined ? sharer : options.viewer,
			workNote: dependencies,
			transcription: {
				userDirectory: dependencies.userDirectory as never,
				transcriber,
				consumeDailyOperation: consume as never,
				now: () => fixedNow,
			},
		},
	};
};

const json = (response: Response | null) =>
	response?.json() as Promise<unknown>;

describe("authentication and routing", () => {
	it("returns null for paths outside the work note API", async () => {
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/works"),
			endpoint().dependencies,
		);
		expect(response).toBeNull();
	});

	it("returns 401 without a viewer", async () => {
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-note-works"),
			endpoint({ viewer: null }).dependencies,
		);
		expect(response?.status).toBe(401);
	});
});

describe("GET /api/work-note-works", () => {
	it("returns visible works with manual fields null", async () => {
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-note-works"),
			endpoint().dependencies,
		);
		expect(response?.status).toBe(200);
		expect(await json(response)).toEqual({ works: [] });
	});

	it("rejects other methods with 405", async () => {
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-note-works", { method: "POST" }),
			endpoint().dependencies,
		);
		expect(response?.status).toBe(405);
	});
});

describe("GET and POST /api/work-notes", () => {
	it("requires workId on GET", async () => {
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes"),
			endpoint().dependencies,
		);
		expect(response?.status).toBe(400);
	});

	it("returns 404 for a work the viewer cannot see", async () => {
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes?workId=missing"),
			endpoint().dependencies,
		);
		expect(response?.status).toBe(404);
		expect(await json(response)).toEqual({ error: "workNotFound" });
	});

	it("creates a note for a new work and returns 201 with the note", async () => {
		const { stores, dependencies } = endpoint();
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					newWorkName: "packing",
					inputKind: "text",
					noteText: "fold first",
				}),
			}),
			dependencies,
		);
		expect(response?.status).toBe(201);
		expect(await json(response)).toEqual({
			workNote: {
				workNoteId: "n1",
				workId: "w1",
				workName: "packing",
				authorUserId: "sharer",
				authorDisplayName: "name-sharer",
				inputKind: "text",
				noteText: "fold first",
				createdAt: fixedNow,
			},
		});
		expect(stores.workNotes).toHaveLength(1);
	});

	it("rejects a body that gives both or neither work target", async () => {
		const { dependencies } = endpoint();
		for (const body of [
			{ workId: "w", newWorkName: "x", inputKind: "text", noteText: "t" },
			{ inputKind: "text", noteText: "t" },
		]) {
			const response = await handleWorkNoteRequest(
				new Request("http://localhost/api/work-notes", {
					method: "POST",
					body: JSON.stringify(body),
				}),
				dependencies,
			);
			expect(response?.status).toBe(400);
			expect(await json(response)).toEqual({ error: "invalidWorkTarget" });
		}
	});

	it("rejects an unknown input kind and invalid JSON", async () => {
		const { dependencies } = endpoint();
		const badKind = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes", {
				method: "POST",
				body: JSON.stringify({
					newWorkName: "x",
					inputKind: "image",
					noteText: "t",
				}),
			}),
			dependencies,
		);
		expect(badKind?.status).toBe(400);
		expect(await json(badKind)).toEqual({ error: "invalidInputKind" });

		const badJson = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes", {
				method: "POST",
				body: "{",
			}),
			dependencies,
		);
		expect(badJson?.status).toBe(400);
		expect(await json(badJson)).toEqual({ error: "invalidJson" });
	});

	it("returns 403 for a viewer without shareKnowledge", async () => {
		const { dependencies } = endpoint({ viewer: reader });
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes", {
				method: "POST",
				body: JSON.stringify({
					newWorkName: "x",
					inputKind: "text",
					noteText: "t",
				}),
			}),
			dependencies,
		);
		expect(response?.status).toBe(403);
	});

	it("returns 400 for an empty note and saves nothing", async () => {
		const { stores, dependencies } = endpoint();
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes", {
				method: "POST",
				body: JSON.stringify({
					newWorkName: "x",
					inputKind: "text",
					noteText: "  ",
				}),
			}),
			dependencies,
		);
		expect(response?.status).toBe(400);
		expect(await json(response)).toEqual({ error: "emptyNoteText" });
		expect(stores.workNotes).toEqual([]);
	});

	it("returns 400 for a note longer than 10,000 characters and saves nothing", async () => {
		const { stores, dependencies } = endpoint();
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes", {
				method: "POST",
				body: JSON.stringify({
					newWorkName: "x",
					inputKind: "text",
					noteText: "a".repeat(10001),
				}),
			}),
			dependencies,
		);
		expect(response?.status).toBe(400);
		expect(await json(response)).toEqual({ error: "noteTextTooLong" });
		expect(stores.workNotes).toEqual([]);
	});

	it("accepts a note of exactly 10,000 characters", async () => {
		const { stores, dependencies } = endpoint();
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes", {
				method: "POST",
				body: JSON.stringify({
					newWorkName: "x",
					inputKind: "text",
					noteText: "a".repeat(10000),
				}),
			}),
			dependencies,
		);
		expect(response?.status).toBe(201);
		expect(stores.workNotes).toHaveLength(1);
	});

	it("returns 404 when the work id has no work visible to the viewer", async () => {
		const { dependencies } = endpoint({
			stores: { workNotes: [note("n", "w", reader)] },
		});
		const response = await handleWorkNoteRequest(
			new Request("http://localhost/api/work-notes?workId=w"),
			dependencies,
		);
		expect(response?.status).toBe(404);
	});
});

describe("POST /api/work-note-transcriptions", () => {
	const audioRequest = (body: BodyInit, contentType = "audio/webm") =>
		new Request("http://localhost/api/work-note-transcriptions", {
			method: "POST",
			headers: { "content-type": contentType },
			body,
		});

	it("returns the transcript and counts the operation", async () => {
		const { consume, dependencies } = endpoint();
		const response = await handleWorkNoteRequest(
			audioRequest(new Uint8Array([1, 2, 3])),
			dependencies,
		);
		expect(response?.status).toBe(200);
		expect(await json(response)).toEqual({ transcriptText: "spoken words" });
		expect(consume).toHaveBeenCalledTimes(1);
	});

	it("returns 429 with availableAt when the daily limit is reached", async () => {
		const { transcriber, dependencies } = endpoint({
			transcriptionCount: "limitReached",
		});
		const response = await handleWorkNoteRequest(
			audioRequest(new Uint8Array([1])),
			dependencies,
		);
		expect(response?.status).toBe(429);
		expect(await json(response)).toEqual({
			error: "dailyLimitReached",
			availableAt: "2026-12-31T15:00:00.000Z" as UtcIso8601,
		});
		expect(transcriber.transcribeWorkNoteAudio).not.toHaveBeenCalled();
	});

	it("returns 415 for a non-audio body without counting", async () => {
		const { consume, dependencies } = endpoint();
		const response = await handleWorkNoteRequest(
			audioRequest(new Uint8Array([1]), "image/png"),
			dependencies,
		);
		expect(response?.status).toBe(415);
		expect(consume).not.toHaveBeenCalled();
	});

	it("returns 413 for audio above 10 MB without counting", async () => {
		const { consume, dependencies } = endpoint();
		const tooLarge = new Uint8Array(workNoteAudioMaximumBytes + 1);
		const response = await handleWorkNoteRequest(
			audioRequest(tooLarge),
			dependencies,
		);
		expect(response?.status).toBe(413);
		expect(consume).not.toHaveBeenCalled();
	});

	it("accepts audio of exactly 10 MB", async () => {
		const { dependencies } = endpoint();
		const response = await handleWorkNoteRequest(
			audioRequest(new Uint8Array(workNoteAudioMaximumBytes)),
			dependencies,
		);
		expect(response?.status).toBe(200);
	});

	it("returns 400 for an empty audio body", async () => {
		const { consume, dependencies } = endpoint();
		const response = await handleWorkNoteRequest(
			audioRequest(new Uint8Array(0)),
			dependencies,
		);
		expect(response?.status).toBe(400);
		expect(consume).not.toHaveBeenCalled();
	});

	it("returns 403 for a viewer without shareKnowledge", async () => {
		const { consume, dependencies } = endpoint({ viewer: reader });
		const response = await handleWorkNoteRequest(
			audioRequest(new Uint8Array([1])),
			dependencies,
		);
		expect(response?.status).toBe(403);
		expect(consume).not.toHaveBeenCalled();
	});
});
