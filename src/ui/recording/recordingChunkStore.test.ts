import { describe, expect, it } from "vitest";
import {
	createRecordingChunkStore,
	planRecordingSalvage,
	type RecordingChunkStorage,
} from "./recordingChunkStore";

const createMemoryStorage = (): RecordingChunkStorage => {
	const chunks = new Map<string, Map<number, Blob>>();
	return {
		async appendChunk(recordingId, sequence, data) {
			const recordingChunks =
				chunks.get(recordingId) ?? new Map<number, Blob>();
			recordingChunks.set(sequence, data);
			chunks.set(recordingId, recordingChunks);
		},
		async listChunks(recordingId) {
			return [...(chunks.get(recordingId) ?? new Map<number, Blob>())]
				.map(([sequence, data]) => ({ sequence, data }))
				.sort((left, right) => left.sequence - right.sequence);
		},
		async deleteRecording(recordingId) {
			chunks.delete(recordingId);
		},
	};
};

describe("createRecordingChunkStore", () => {
	it("lists chunks in sequence order regardless of arrival order", async () => {
		const store = createRecordingChunkStore(createMemoryStorage());
		await store.appendChunk("recording", 2, new Blob(["second"]));
		await store.appendChunk("recording", 1, new Blob(["first"]));

		expect(
			(await store.listChunks("recording")).map((chunk) => chunk.sequence),
		).toEqual([1, 2]);
	});

	it("deletes all chunks for a recording and returns an empty list for an unknown recording", async () => {
		const store = createRecordingChunkStore(createMemoryStorage());
		await store.appendChunk("recording", 1, new Blob(["first"]));
		await store.deleteRecording("recording");

		expect(await store.listChunks("recording")).toEqual([]);
		expect(await store.listChunks("unknown")).toEqual([]);
	});

	it("keeps one entry when a sequence is appended twice", async () => {
		const store = createRecordingChunkStore(createMemoryStorage());
		await store.appendChunk("recording", 1, new Blob(["first"]));
		await store.appendChunk("recording", 1, new Blob(["replacement"]));

		expect(await store.listChunks("recording")).toHaveLength(1);
		expect(await (await store.listChunks("recording"))[0]?.data.text()).toBe(
			"replacement",
		);
	});
});

describe("planRecordingSalvage", () => {
	it("plans leftover chunks as a salvage upload request", () => {
		expect(planRecordingSalvage([{ sequence: 2 }, { sequence: 1 }])).toEqual({
			hasAnyChunk: true,
			orderedChunkCount: 2,
		});
	});

	it("marks a recording with no leftover chunks as having nothing to save", () => {
		expect(planRecordingSalvage([])).toEqual({
			hasAnyChunk: false,
			orderedChunkCount: 0,
		});
	});
});
