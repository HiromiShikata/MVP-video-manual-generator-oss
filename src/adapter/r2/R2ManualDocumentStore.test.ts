import { describe, expect, it } from "vitest";
import type { ManualDocument } from "../../domain/manual/createManualDocument";
import type { ManualId, RecordingId } from "../../domain/shared/ids";
import { type R2Like, R2ManualDocumentStore } from "./R2ManualDocumentStore";

const createBucket = () => {
	const objects = new Map<string, string>();
	const bucket: R2Like = {
		put: async (key, value) => {
			objects.set(key, value);
		},
		get: async (key) => {
			const value = objects.get(key);
			return value === undefined ? null : { text: async () => value };
		},
	};
	return { bucket, objects };
};

const manualId = "manual-1" as ManualId;

const document: ManualDocument = {
	manualId,
	manualVersionNumber: 3,
	prerequisites: ["Sign in"],
	completionCriteria: "Saved",
	steps: [
		{
			stepNumber: 1,
			instruction: "Click save",
			sceneRecordingId: "recording-1" as RecordingId,
			sceneRecordingOffsetSeconds: 12,
		},
	],
};

describe("R2ManualDocumentStore saveManualDocument", () => {
	it("stores the document JSON under the literal versioned document key", async () => {
		const { bucket, objects } = createBucket();

		await new R2ManualDocumentStore(bucket).saveManualDocument({
			manualId,
			manualVersionNumber: 3,
			document,
		});

		expect(objects.get("manuals/manual-1/versions/3/document.json")).toBe(
			JSON.stringify(document),
		);
		expect(objects.size).toBe(1);
	});
});

describe("R2ManualDocumentStore findManualDocument", () => {
	it("returns the stored document equal to the saved one", async () => {
		const { bucket } = createBucket();
		const store = new R2ManualDocumentStore(bucket);
		await store.saveManualDocument({
			manualId,
			manualVersionNumber: 3,
			document,
		});

		const found = await store.findManualDocument({
			manualId,
			manualVersionNumber: 3,
		});

		expect(found).toEqual(document);
	});

	it.each([
		{ title: "the version was never stored", manualId: "manual-1", version: 4 },
		{ title: "the manual was never stored", manualId: "manual-2", version: 3 },
	])("returns null when $title", async ({ manualId: id, version }) => {
		const { bucket } = createBucket();
		const store = new R2ManualDocumentStore(bucket);
		await store.saveManualDocument({
			manualId,
			manualVersionNumber: 3,
			document,
		});

		const found = await store.findManualDocument({
			manualId: id as ManualId,
			manualVersionNumber: version,
		});

		expect(found).toBeNull();
	});
});

describe("createR2ManualDocumentStore", () => {
	it("creates a manual document store that saves and finds documents", async () => {
		const { createR2ManualDocumentStore } = await import(
			"./R2ManualDocumentStore"
		);
		const { bucket } = createBucket();
		const store = createR2ManualDocumentStore(bucket);

		await store.saveManualDocument({
			manualId,
			manualVersionNumber: 3,
			document,
		});

		expect(
			await store.findManualDocument({
				manualId,
				manualVersionNumber: 3,
			}),
		).toEqual(document);
	});
});
